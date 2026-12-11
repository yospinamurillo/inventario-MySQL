# Inventario (Flask + MySQL) — Paso 3

Proyecto sencillo de inventario web:

- **Frontend:** HTML, CSS y JavaScript (interfaz interactiva).
- **Backend:** Python (Flask).
- **Base de datos:** MySQL.

La idea es **empezar pequeño** y agregar funciones poco a poco.

## Estado actual (Paso 3)

- Registro e inicio de sesión (sesión con Flask).
- Contraseñas guardadas con hash (`werkzeug`).
- **Permisos por rol**:
  - `admin`: ver/agregar/editar/eliminar productos y gestionar roles de usuarios.
  - `vendedor`: ver/agregar/editar productos (sin eliminar).
- Primer usuario registrado = `admin` (bootstrap). Los siguientes = `vendedor`.
- **Edición de productos** (`PUT /api/products/<id>`).
- **Auditoría / movimientos**: tabla `movements` con registro de quién creó/editó/eliminó productos y detalle del cambio.
- Rutas protegidas por sesión y rol (validación de rol en BD en acciones sensibles).
- Consultas SQL parametrizadas.

## Próximos pasos sugeridos (de a uno)

1. ~~Inicio de sesión y rutas protegidas~~ (hecho).
2. ~~Permisos por rol (`admin` / `vendedor`)~~ (hecho).
3. ~~Editar producto~~ (hecho).
4. ~~Auditoría/movimientos (quién cambió qué)~~ (hecho).
5. **Búsqueda/filtro** por nombre o SKU.
6. **Stock mínimo** y alertas.
7. **Movimientos de stock** (entradas/salidas con cantidad) separados de la auditoría.

> Si ya habías creado la BD antes de estos pasos, ejecuta en MySQL lo que falte:
> ```sql
> USE inventario_app;
>
> CREATE TABLE IF NOT EXISTS users (
>   id INT AUTO_INCREMENT PRIMARY KEY,
>   username VARCHAR(50) NOT NULL UNIQUE,
>   password_hash VARCHAR(255) NOT NULL,
>   role VARCHAR(20) NOT NULL DEFAULT 'admin',
>   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
> );
>
> CREATE TABLE IF NOT EXISTS movements (
>   id INT AUTO_INCREMENT PRIMARY KEY,
>   product_id INT DEFAULT NULL,
>   product_name VARCHAR(120) NOT NULL,
>   user_id INT DEFAULT NULL,
>   username VARCHAR(50) NOT NULL,
>   action VARCHAR(30) NOT NULL,
>   detail TEXT,
>   created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
> );
> ```

## Estructura

```
inventario_mysql/
├── app.py
├── db.py
├── schema.sql
├── requirements.txt
├── .env.example
├── .gitignore
├── templates/
│   └── index.html
└── static/
    ├── styles.css
    └── app.js
```

## Cómo ejecutarlo

### 1) Crear y activar entorno virtual

**Windows (PowerShell):**
```powershell
cd inventario_mysql
python -m venv .venv
.venv\Scripts\Activate.ps1
```

**macOS / Linux:**
```bash
cd inventario_mysql
python3 -m venv .venv
source .venv/bin/activate
```

### 2) Instalar dependencias

```bash
pip install -r requirements.txt
```

### 3) Crear la base de datos

```bash
mysql -u root -p < schema.sql
```

(Esto crea la base de datos `inventario_app` y la tabla `products`).

### 4) Configurar variables de entorno

```powershell
Copy-Item .env.example .env
```

Edita `.env` con tus credenciales de MySQL.

### 5) Ejecutar

```bash
python app.py
```

Abre: http://127.0.0.1:5000

## Nota

- El archivo `.env` no se debe subir a GitHub (ya está en `.gitignore`).
- Si quieres subir este proyecto a GitHub, usa el mismo flujo: `git init`, `git add .`, `git commit`, crear repo vacío y `git push`.
