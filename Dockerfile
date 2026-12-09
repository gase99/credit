FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DB_PATH=/app/data/nabzcoin.db \
    PORT=8080

WORKDIR /app

COPY requirements.txt ./requirements.txt
RUN python -m pip install --no-cache-dir --upgrade pip \
    && python -m pip install --no-cache-dir -r requirements.txt

COPY --chown=10001:10001 src ./src
COPY --chown=10001:10001 README.md LICENSE ./
RUN mkdir -p /app/data && chown -R 10001:10001 /app

USER 10001:10001
VOLUME ["/app/data"]
EXPOSE 8080

CMD ["python", "-m", "src.main"]
