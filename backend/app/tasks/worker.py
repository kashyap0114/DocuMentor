import os
import time
import random
import fitz  # PyMuPDF
from celery import shared_task
from sqlalchemy.orm import Session

from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_core.documents import Document as LangchainDocument
from qdrant_client import QdrantClient
from qdrant_client.http.models import Distance, VectorParams
from langchain_qdrant import QdrantVectorStore

from app.tasks.celery_app import celery_app
from app.core.config import settings
from app.db.session import SessionLocal

from app.models.user import User
from app.models.document import Document
from app.models.chat import Chat, Message

@celery_app.task(bind=True, max_retries=3)
def process_document_task(self, document_id: str, user_id: str, file_path: str):
    """
    Background task to parse, chunk, and embed a document with PAGE NUMBER and BOUNDING BOX METADATA attached.
    """
    db: Session = SessionLocal()
    doc_record = db.query(Document).filter(Document.id == document_id).first()
    
    if not doc_record:
        db.close()
        return "Document record not found."

    try:
        doc_record.status = "processing"
        db.commit()

        ext = os.path.splitext(file_path)[1].lower()
        raw_docs = []
        pdf_document = None

        # 1. PAGE-AWARE PARSING: Extract text page-by-page and tag with 1-indexed page numbers
        if ext == ".pdf":
            pdf_document = fitz.open(file_path)
            for page_num in range(len(pdf_document)):
                page = pdf_document[page_num]
                page_text = page.get_text("text")
                if page_text.strip():
                    raw_docs.append(
                        LangchainDocument(
                            page_content=page_text,
                            metadata={"page_number": page_num + 1}  # 1-indexed for human reading
                        )
                    )
        elif ext in [".txt", ".csv", ".md"]:
            with open(file_path, "r", encoding="utf-8") as f:
                full_text = f.read()
                raw_docs.append(LangchainDocument(page_content=full_text, metadata={"page_number": 1}))
        else:
            raise ValueError(f"Unsupported file extension for parsing: {ext}")

        # 2. Split documents while preserving parent metadata tags
        text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=1000,
            chunk_overlap=200,
            separators=["\n\n", "\n", ".", " ", ""]
        )
        
        docs = text_splitter.split_documents(raw_docs)
        
        # 3. BOUNDING BOX COMPUTATION (PyMuPDF coordinate extraction)
        for i, doc in enumerate(docs):
            doc.metadata["document_id"] = str(document_id)
            doc.metadata["user_id"] = str(user_id)
            doc.metadata["chunk_index"] = i
            
            page_num = doc.metadata.get("page_number", 1)
            doc.metadata["page_number"] = page_num
            doc.metadata["bbox"] = None

            # Calculate normalized [x0, y0, x1, y1] coordinates (0.0 to 1.0) for PDF rendering
            if pdf_document and (page_num - 1) < len(pdf_document):
                page = pdf_document[page_num - 1]
                snippet = doc.page_content[:80].strip().replace("\n", " ")
                rects = page.search_for(snippet)
                
                # Fallback to shorter snippet if initial search fails
                if not rects and len(snippet) > 30:
                    snippet = snippet[:30]
                    rects = page.search_for(snippet)

                if rects:
                    r = rects[0]
                    page_w = page.rect.width
                    page_h = page.rect.height
                    if page_w > 0 and page_h > 0:
                        doc.metadata["bbox"] = [
                            round(r.x0 / page_w, 4),
                            round(r.y0 / page_h, 4),
                            round(r.x1 / page_w, 4),
                            round(r.y1 / page_h, 4)
                        ]

        if pdf_document:
            pdf_document.close()
            
        # 4. Initialize Qdrant Client
        qdrant_client = QdrantClient(url=settings.QDRANT_URL)
        collection_name = "documentor_vectors_v2"

        try:
            qdrant_client.get_collection(collection_name)
        except Exception:
            qdrant_client.create_collection(
                collection_name=collection_name,
                vectors_config=VectorParams(size=3072, distance=Distance.COSINE)
            )

        # 5. Generate Embeddings & Store Sequentially
        embeddings_model = GoogleGenerativeAIEmbeddings(
            model="gemini-embedding-2", 
            google_api_key=settings.GEMINI_API_KEY
        )
        
        vector_store = QdrantVectorStore(
            client=qdrant_client,
            collection_name=collection_name,
            embedding=embeddings_model,
        )

        for doc in docs:
            vector_store.add_documents(documents=[doc])
            time.sleep(0.75)

        doc_record.status = "completed"
        db.commit()

    except Exception as e:
        doc_record.status = "failed"
        db.commit()
        raise self.retry(exc=e, countdown=60)
        
    finally:
        db.close()

    return f"Successfully processed document {document_id}"