
# Техническое Задание на Бэкенд: Resource Planning System

## 1. Общее описание
Разработка серверной части (API) для системы ресурсного планирования. Бэкенд обеспечивает хранение данных в PostgreSQL, авторизацию и API для фронтенда.
**Инфраструктура**: Решение должно разворачиваться через `docker-compose` (Бэкенд + БД).

## 2. Стек Технологий
*   **Язык**: Python (FastAPI) или Node.js (NestJS) — *на выбор разработчика, если нет жесткого требования.* Рекомендуется **Node.js (NestJS)** для единого стека с фронтендом.
*   **База данных**: PostgreSQL.
*   **ORM**: Prisma (для Node.js) или SQLAlchemy (для Python).
*   **Контейнеризация**: Docker, Docker Compose.
*   **Auth**: JWT (JSON Web Tokens).

## 3. Модель Данных (Схема БД)

### 3.1. Пользователи и Права (IAM)
Система прав — гибридная (Роль + Granular ACL).
*   **Users**
    *   `id`: UUID
    *   `login`: String (Unique)
    *   `password_hash`: String
    *   `is_superadmin`: Boolean (Полный доступ ко всему)
    *   `global_permissions`: JSON или Bitmask
        *   `can_edit_project_list`: Создание/Удаление проектов.
        *   `can_edit_employee_list`: Создание/Удаление сотрудников.
*   **ProjectAccess** (Доступ к конкретным проектам)
    *   `user_id`: FK
    *   `project_id`: FK
    *   `permission_level`: Enum (read, write_wbs, write_meta)
*   **DepartmentAccess** (Доступ к конкретным отделам)
    *   `user_id`: FK
    *   `department_id`: FK
    *   `permission_level`: Enum (read, manage_allocations)

### 3.2. Справочники и Ресурсы
*   **Departments**
    *   `id`: UUID, `name`: String
*   **Positions/Roles**
    *   `id`: UUID, `name`: String (Analyst, Backend...)
*   **Grades**
    *   `id`: UUID, `name`: String (Junior, Senior...)
*   **Employees**
    *   `id`: UUID
    *   `full_name`: String
    *   `department_id`: FK -> Departments
    *   `role_id`: FK -> Positions
    *   `grade_id`: FK -> Grades

### 3.3. Планирование Загрузки (Time-based Allocations)
*   **Allocations** (Помесячное планирование)
    *   `id`: UUID
    *   `employee_id`: FK -> Employees
    *   `project_id`: FK -> Projects
    *   `year`: Integer (e.g., 2024)
    *   `month`: Integer (1-12)
    *   `load_percent`: Integer (0-100)
    *   *Constraint*: Unique(employee_id, project_id, year, month)

### 3.4. Проекты и WBS
*   **Projects**
    *   `id`: UUID
    *   `name`: String
    *   `contract_code`: String
    *   `stages`: JSON/Array (Список этапов)
*   **Tasks**
    *   `id`: UUID
    *   `project_id`: FK
    *   `stage`: String
    *   `system`: String
    *   `epic`: String
    *   `result`: String
    *   `priority`: Float
    *   `status_percent`: Integer
    *   `complexity_global`: Integer (1-3)
    *   `start_date`: Date
    *   `release_date`: Date
*   **TaskDepartmentEstimates** (Детализация по отделам)
    *   `id`: UUID
    *   `task_id`: FK -> Tasks
    *   `department_type`: String (analytics, backend...)
    *   `hours_estimate`: Integer (Оценка в часах)
    *   `complexity`: Integer (1-3, локальная сложность)
    *   `description`: Text
    *   `milestone_date`: Date (Контрольная точка)

## 4. Основные Endpoints

### Auth
*   `POST /auth/login` -> { access_token }

### Resource Planning
*   `GET /allocations?department_id=X&year=2024` -> Матрица загрузки сотрудников отдела по месяцам.
*   `POST /allocations` -> Установка загрузки (Upsert: если есть запись на этот месяц/проект — обновить, нет — создать).
    *   Body: `{ employee_id, project_id, year, month, load_percent }`

### WBS
*   `GET /projects/:id/wbs` -> Полное дерево задач.
*   `POST /tasks` -> Создание задачи (проверка прав `write_wbs` на проект).

### Analytics
*   `GET /analytics/capacity-vs-load`
    *   Input: `department_id`, `start_date`, `end_date`
    *   Logic:
        1.  **Capacity**: Count(Employees in dict) * 160h (или по производственному календарю).
        2.  **Allocated**: Select Sum(load_percent) from Allocations.
        3.  **Required (WBS)**: Sum(TaskDepartmentEstimates.hours) распределенная равномерно между start/release date задачи, накладывая на месяцы.
    *   Output: JSON для графика (Capacity/Allocated/Required по месяцам).

## 5. Требования к разработке
1.  **Docker**: `Dockerfile` для API, `docker-compose.yml` поднимающий API + Postgres.
2.  **Migration**: Скрипты миграции БД (Alembic или TypeORM/Prisma Migrations).
3.  **Seeds**: Скрипт начального наполнения (создать admin/admin, пару тестовых отделов/проектов), чтобы система не была пустой при первом запуске.
4.  **Mock Mode**: Если переменная окружения `MOCK_DB=true`, можно отдавать статику (опционально, приоритет — реальная БД).

## 6. План перехода (Фронтенд)
Фронтенд пока продолжает работать на `mockData.js`.
По мере готовности API, в фронтенд добавляется слой API-клиента (`axios` + `react-query`), который при наличии `VITE_USE_API=true` ходит в бэкенд, иначе — в моки.
