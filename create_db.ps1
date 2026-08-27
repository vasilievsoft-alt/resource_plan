<#
.SYNOPSIS
Скрипт для создания базы данных и пользователя в уже запущенном Docker-контейнере PostgreSQL.

.DESCRIPTION
Подключается к контейнеру rp_postgres и создает там нового пользователя и БД.

.EXAMPLE
.\create_db.ps1 -DbName "my_new_db" -DbUser "my_new_user" -DbPassword "my_secret_password"
#>

param (
    [string]$DbName = "my_new_db",
    [string]$DbUser = "my_new_user",
    [string]$DbPassword = "my_secret_password",
    [string]$ContainerName = "postgres",
    [string]$AdminUser = "postgres",
    [string]$AdminPassword = "your_admin_password", # <- Впишите сюда пароль суперпользователя
    [string]$AdminDb = "postgres"
)

Write-Host "Создаем пользователя '$DbUser' и базу данных '$DbName' в контейнере '$ContainerName'..." -ForegroundColor Cyan

# Выполняем SQL через docker exec. Передаем пароль админа через переменную окружения PGPASSWORD
try {
    # Создаем пользователя
    docker exec -i -e PGPASSWORD="$AdminPassword" $ContainerName psql -U $AdminUser -d $AdminDb -c "CREATE USER `"$DbUser`" WITH PASSWORD '$DbPassword';"
    
    # Создаем БД
    docker exec -i -e PGPASSWORD="$AdminPassword" $ContainerName psql -U $AdminUser -d $AdminDb -c "CREATE DATABASE `"$DbName`" OWNER `"$DbUser`';"
    
    Write-Host "`nГотово! Данные для подключения:" -ForegroundColor Green
    Write-Host "Хост: localhost"
    Write-Host "Порт: 5432"
    Write-Host "БД: $DbName"
    Write-Host "Пользователь: $DbUser"
    Write-Host "Пароль: $DbPassword"
} catch {
    Write-Host "Ошибка при выполнении запросов: $_" -ForegroundColor Red
}
