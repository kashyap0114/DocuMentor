# Use official lightweight Python image
FROM python:3.12-slim

# Prevent Python from writing pyc files and enable unbuffered logging (great for Docker logs)
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

# Set working directory inside the container
WORKDIR /app

# Install system dependencies required for PyMuPDF (fitz) and PostgreSQL C-client
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    libpq-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Copy requirements and install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Copy the entire backend application code
COPY . .

# Create the directory for shared uploaded documents
RUN mkdir -p /app/uploads

# Expose the FastAPI port
EXPOSE 8000

# Default command (will be overridden in docker-compose for the Celery worker)
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]