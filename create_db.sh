#!/bin/bash
# Скрипт для создания БД и пользователя в уже запущенном контейнере PostgreSQL
# Использование: ./create_db.sh [имя_бд] [имя_пользователя] [пароль]

CONTAINER_NAME="postgres"
ADMIN_USER="postgres"
ADMIN_PASSWORD="your_admin_password" # <- Впишите сюда пароль суперпользователя
ADMIN_DB="postgres"

# Считываем параметры с дефолтными значениями, если они не переданы
NEW_DB=${1:-"my_new_db"}
NEW_USER=${2:-"my_new_user"}
NEW_PASSWORD=${3:-"my_secret_password"}

echo "Создаем пользователя '$NEW_USER' и базу данных '$NEW_DB' в контейнере '$CONTAINER_NAME'..."

# Создаем пользователя (игнорируем ошибку, если он уже существует)
docker exec -i -e PGPASSWORD="$ADMIN_PASSWORD" $CONTAINER_NAME psql -U $ADMIN_USER -d $ADMIN_DB -c "CREATE USER \"$NEW_USER\" WITH PASSWORD '$NEW_PASSWORD';"

# Создаем БД (владельцем будет новый пользователь)
docker exec -i -e PGPASSWORD="$ADMIN_PASSWORD" $CONTAINER_NAME psql -U $ADMIN_USER -d $ADMIN_DB -c "CREATE DATABASE \"$NEW_DB\" OWNER \"$NEW_USER\";"

echo "Готово! Данные для подключения:"
echo "Хост: localhost"
echo "Порт: 5432"
echo "БД: $NEW_DB"
echo "Пользователь: $NEW_USER"
echo "Пароль: $NEW_PASSWORD"
