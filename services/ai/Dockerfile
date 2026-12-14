FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000

RUN useradd -m -u 1000 user

WORKDIR /home/user/app

COPY --chown=user:user pyproject.toml ./
RUN pip install --upgrade pip && pip install .

COPY --chown=user:user app ./app

USER user
ENV HOME=/home/user

EXPOSE 8000

CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
