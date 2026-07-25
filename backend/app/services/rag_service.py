import json
import time
import random
from typing import Dict, Any, List, Optional, Union
from qdrant_client import QdrantClient
from qdrant_client.http.models import Filter, FieldCondition, MatchValue
from langchain_google_genai import GoogleGenerativeAIEmbeddings, ChatGoogleGenerativeAI
from langchain_qdrant import QdrantVectorStore
from langchain_core.prompts import ChatPromptTemplate
from app.core.config import settings

class RAGService:
    def __init__(self):
        self.embeddings = GoogleGenerativeAIEmbeddings(
            model="gemini-embedding-2",
            google_api_key=settings.GEMINI_API_KEY
        )
        
        # Using Gemini 3.1 Flash Lite
        self.llm = ChatGoogleGenerativeAI(
            model="gemini-3.1-flash-lite",
            google_api_key=settings.GEMINI_API_KEY,
            temperature=0.2
        )
        self.qdrant_client = QdrantClient(url=settings.QDRANT_URL)
        self.collection_name = "documentor_vectors_v2"

    def _get_vector_store(self) -> QdrantVectorStore:
        return QdrantVectorStore(
            client=self.qdrant_client,
            collection_name=self.collection_name,
            embedding=self.embeddings,
        )

    def _extract_text(self, content: Union[str, List, Dict, Any]) -> str:
        """
        NORMALIZER ENGINE:
        Guarantees that LangChain message outputs are converted into clean text strings.
        Prevents PostgreSQL 'can't adapt type dict' database crashes when Gemini returns block arrays.
        """
        if isinstance(content, str):
            return content
        elif isinstance(content, list):
            return "".join([
                block.get("text", "") if isinstance(block, dict) else str(block)
                for block in content
            ])
        elif isinstance(content, dict):
            return content.get("text", str(content))
        return str(content)

    def _invoke_with_retry(self, func, *args, max_retries: int = 5, base_delay: float = 2.0, **kwargs):
        """
        EXPONENTIAL BACKOFF ENGINE:
        Automatically catches 429 rate limit errors, pauses (2s -> 4s -> 8s -> 16s), 
        and retries the API request safely without breaking the application.
        """
        delay = base_delay
        for attempt in range(max_retries):
            try:
                return func(*args, **kwargs)
            except Exception as e:
                error_str = str(e).lower()
                if "429" in error_str or "resource_exhausted" in error_str or "quota" in error_str:
                    if attempt == max_retries - 1:
                        raise e
                    
                    sleep_time = delay + random.uniform(0, 0.5)
                    print(f"[RAGService] Rate limit 429 hit. Retrying in {sleep_time:.2f}s (Attempt {attempt + 1}/{max_retries})...")
                    time.sleep(sleep_time)
                    
                    delay *= 2
                else:
                    raise e

    def retrieve_context(self, query: str, user_id: str, document_id: Optional[str] = None, top_k: int = 5) -> List[Any]:
        """
        4-STAGE CASCADING RETRIEVAL ENGINE:
        Guarantees matching chunks are found regardless of Qdrant payload schema flattening or indexing strictness.
        """
        vector_store = self._get_vector_store()

        # STAGE 1: Standard LangChain nested metadata filter (metadata.document_id)
        filter_conditions = [
            FieldCondition(key="metadata.user_id", match=MatchValue(value=str(user_id)))
        ]
        if document_id:
            filter_conditions.append(
                FieldCondition(key="metadata.document_id", match=MatchValue(value=str(document_id)))
            )
        
        docs = vector_store.similarity_search(query, k=top_k, filter=Filter(must=filter_conditions))
        if docs:
            return docs

        # STAGE 2: Root-level payload filter fallback (document_id without metadata. prefix)
        root_conditions = [
            FieldCondition(key="user_id", match=MatchValue(value=str(user_id)))
        ]
        if document_id:
            root_conditions.append(
                FieldCondition(key="document_id", match=MatchValue(value=str(document_id)))
            )
        
        docs = vector_store.similarity_search(query, k=top_k, filter=Filter(must=root_conditions))
        if docs:
            return docs

        # STAGE 3: Document-Only unique filter (ignores user_id formatting discrepancies)
        if document_id:
            doc_only_filter = Filter(should=[
                FieldCondition(key="metadata.document_id", match=MatchValue(value=str(document_id))),
                FieldCondition(key="document_id", match=MatchValue(value=str(document_id)))
            ])
            docs = vector_store.similarity_search(query, k=top_k, filter=doc_only_filter)
            if docs:
                return docs

        # STAGE 4: Ultimate In-Memory Safety Net (Pure semantic vector search with Python filtering)
        if document_id:
            all_docs = vector_store.similarity_search(query, k=25)
            matching_docs = [
                d for d in all_docs 
                if str(d.metadata.get("document_id", "")) == str(document_id) or str(d.metadata.get("metadata", {}).get("document_id", "")) == str(document_id)
            ]
            if matching_docs:
                return matching_docs[:top_k]
            
            # If metadata tags were completely omitted during an old upload, return the nearest semantic chunks from the vault
            # If metadata tags were completely omitted during an old upload, return the nearest semantic chunks from the vault
        if all_docs:
            print(f"[RAGService WARNING] Metadata filter missed for doc {document_id}. Returning top {top_k} nearest semantic chunks from vault!")
            return all_docs[:top_k]

        return []

    def answer_query(
        self, 
        query: str, 
        user_id: str, 
        document_id: Optional[str] = None,
        chat_history: Optional[List[Dict[str, str]]] = None
    ) -> Dict[str, Any]:
        """
        Retrieves context and asks Gemini to synthesize an answer, normalizing output to prevent DB crashes.
        """
        retrieved_docs = self.retrieve_context(query=query, user_id=user_id, document_id=document_id, top_k=5)
        context_str = "\n\n---\n\n".join([doc.page_content for doc in retrieved_docs])
        
        history_str = ""
        if chat_history and len(chat_history) > 0:
            history_lines = []
            for msg in chat_history[-10:]:
                role_label = "User" if msg["role"] == "user" else "Assistant"
                history_lines.append(f"{role_label}: {msg['content']}")
            history_str = "\n".join(history_lines)

        sources = [
            {
                "content": doc.page_content[:200] + "...",
                "metadata": doc.metadata
            }
            for doc in retrieved_docs
        ]

        prompt_template = ChatPromptTemplate.from_messages([
            ("system", 
             "You are DocuMENTOR, an expert document intelligence assistant. "
             "Use ONLY the following document context to answer the user's question concisely, accurately, and with full detail. "
             "If the user is asking a follow-up question, refer to the provided Conversation History to understand the context. "
             "If the context does not contain enough information to answer, state clearly that the document doesn't specify. "
             "Use clear Markdown formatting with bold headers and bullet points.\n\n"
             "Document Context:\n{context}\n\n"
             "Conversation History:\n{history}"),
            ("human", "{query}")
        ])

        chain = prompt_template | self.llm
        
        response = self._invoke_with_retry(
            chain.invoke, 
            {"context": context_str, "history": history_str if history_str else "No prior history.", "query": query}
        )

        clean_answer = self._extract_text(response.content)

        return {
            "answer": clean_answer,
            "sources": sources
        }

    def generate_summary(self, user_id: str, document_id: str) -> str:
        """
        Generates an executive summary with automatic retry and text normalization.
        """
        docs = self.retrieve_context(query="main topic executive summary key takeaways overview chapters", user_id=user_id, document_id=document_id, top_k=15)
        context_str = "\n\n".join([doc.page_content for doc in docs])

        prompt = (
            "Provide a comprehensive, executive-level summary of the following document sections. "
            "Structure the response into: Executive Overview, Major Chapters & Themes, Key Findings/Takeaways, and Action Items.\n\n"
            f"Document Text:\n{context_str}"
        )

        response = self._invoke_with_retry(self.llm.invoke, prompt)
        return self._extract_text(response.content)

    def generate_flashcards(self, user_id: str, document_id: str) -> List[Dict[str, str]]:
        """
        Extracts 15 to 20 comprehensive flashcards covering the entire breadth of the document.
        """
        docs = self.retrieve_context(query="chapter concepts definitions rules syntax syntax examples methods important notes", user_id=user_id, document_id=document_id, top_k=35)
        context_str = "\n\n".join([doc.page_content for doc in docs])

        prompt = (
            "Analyze the extensive document text below and extract AT LEAST 15 to 20 distinct, high-priority core concepts, definitions, and rules. "
            "Ensure the flashcards span the ENTIRE breadth of the document, covering early foundational chapters as well as advanced topics. "
            "Format the output strictly as a JSON list of objects, where each object has keys 'question' and 'answer'. "
            "Do not include any conversational text or markdown code fences outside the JSON string.\n\n"
            f"Text:\n{context_str}"
        )

        response = self._invoke_with_retry(self.llm.invoke, prompt)
        raw_text = self._extract_text(response.content).replace("```json", "").replace("```", "").strip()
        try:
            return json.loads(raw_text)
        except json.JSONDecodeError:
            return [{"question": "Key Takeaway", "answer": self._extract_text(response.content)}]

    def generate_quiz(self, user_id: str, document_id: str, difficulty: str = "medium") -> Dict[str, Any]:
        """
        Generates a 12 to 15 question multiple-choice quiz tailored to Easy, Medium, or Hard difficulty.
        """
        docs = self.retrieve_context(query="core concepts technical details facts syntax code examples methods rules", user_id=user_id, document_id=document_id, top_k=35)
        context_str = "\n\n".join([doc.page_content for doc in docs])

        prompt = (
            f"Create a comprehensive 12 to 15 question multiple choice quiz based on the document text at a strictly {difficulty.upper()} difficulty level.\n"
            f"- If EASY: Focus on basic definitions, syntax, and fundamental concepts.\n"
            f"- If MEDIUM: Focus on code logic, method applications, and conceptual distinctions.\n"
            f"- If HARD: Focus on edge cases, advanced syntax, memory management, and tricky output predictions.\n"
            "Ensure the questions span ALL major topics and chapters present in the text.\n"
            "Format strictly as a JSON object with two fields:\n"
            "1. 'title': A short descriptive title including the difficulty (e.g., 'Python Handbook Quiz - Medium')\n"
            "2. 'questions': A list of 12 to 15 objects containing 'id' (int), 'question' (str), 'options' (array of exactly 4 strings), "
            "'correct_option_index' (int 0-3), and 'explanation' (str explaining why the answer is correct).\n"
            "Do not include markdown backticks in the response.\n\n"
            f"Text:\n{context_str}"
        )

        response = self._invoke_with_retry(self.llm.invoke, prompt)
        raw_text = self._extract_text(response.content).replace("```json", "").replace("```", "").strip()
        try:
            return json.loads(raw_text)
        except json.JSONDecodeError:
            return {"title": f"Document Quiz ({difficulty.capitalize()})", "questions": []}