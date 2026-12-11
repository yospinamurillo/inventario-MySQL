import os
from decimal import Decimal
from functools import wraps

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request, session
from werkzeug.security import check_password_hash, generate_password_hash

import db

load_dotenv()

app = Flask(__name__)
app.secret_key = os.getenv("SECRET_KEY", "dev-secret-change-me")


def login_required(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({"error": "No autenticado"}), 401
        return fn(*args, **kwargs)

    return wrapper


def role_required(*roles):
    """Restringe acceso por rol. Verifica el rol actual en BD."""
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            if "user_id" not in session:
                return jsonify({"error": "No autenticado"}), 401

            user = db.get_user_by_username(session.get("username", ""))
            if not user:
                session.clear()
                return jsonify({"error": "No autenticado"}), 401

            session["role"] = user.get("role", "admin")
            if session["role"] not in roles:
                return jsonify({"error": "No tienes permisos para esta acción"}), 403
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def serialize_product(row):
    """Normaliza tipos para JSON."""
    if row is None:
        return None
    return {
        "id": row["id"],
        "name": row["name"],
        "sku": row["sku"],
        "quantity": int(row["quantity"]),
        "price": float(row["price"]) if isinstance(row["price"], Decimal) else row["price"],
        "created_at": row["created_at"].isoformat(sep=" ", timespec="seconds")
        if row.get("created_at")
        else None,
    }


@app.route("/")
def index():
    return render_template("index.html")


# --- Auth ---

@app.route("/api/register", methods=["POST"])
def register():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    if len(username) < 3 or len(username) > 50:
        return jsonify({"error": "El usuario debe tener entre 3 y 50 caracteres"}), 400
    if len(password) < 6:
        return jsonify({"error": "La contraseña debe tener al menos 6 caracteres"}), 400

    existing = db.get_user_by_username(username)
    if existing:
        return jsonify({"error": "El usuario ya existe"}), 409

    # Primer usuario = admin (bootstrap). Los demás = vendedor.
    role = "admin" if db.count_users() == 0 else "vendedor"

    password_hash = generate_password_hash(password)
    user_id = db.create_user(username, password_hash, role=role)
    session["user_id"] = user_id
    session["username"] = username
    session["role"] = role
    return jsonify(
        {"ok": True, "user": {"id": user_id, "username": username, "role": role}}
    ), 201


@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip()
    password = data.get("password") or ""

    user = db.get_user_by_username(username)
    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Usuario o contraseña incorrectos"}), 401

    session["user_id"] = user["id"]
    session["username"] = user["username"]
    session["role"] = user.get("role", "admin")
    return jsonify(
        {
            "ok": True,
            "user": {
                "id": user["id"],
                "username": user["username"],
                "role": user.get("role", "admin"),
            },
        }
    )


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"ok": True})


@app.route("/api/me")
def me():
    if "user_id" not in session:
        return jsonify({"authenticated": False})

    # Refrescar rol desde BD para reflejar cambios de permisos
    user = db.get_user_by_username(session.get("username", ""))
    if not user:
        session.clear()
        return jsonify({"authenticated": False})

    session["role"] = user.get("role", "admin")
    return jsonify(
        {
            "authenticated": True,
            "user": {
                "id": user["id"],
                "username": user["username"],
                "role": user.get("role", "admin"),
            },
        }
    )


# --- Gestión de usuarios (solo admin) ---

@app.route("/api/users", methods=["GET"])
@role_required("admin")
def get_users():
    users = []
    for u in db.list_users():
        users.append(
            {
                "id": u["id"],
                "username": u["username"],
                "role": u["role"],
                "created_at": u["created_at"].isoformat(sep=" ", timespec="seconds")
                if u.get("created_at")
                else None,
            }
        )
    return jsonify({"users": users})


@app.route("/api/users/<int:user_id>/role", methods=["PATCH"])
@role_required("admin")
def change_role(user_id):
    data = request.get_json(silent=True) or {}
    role = (data.get("role") or "").strip().lower()

    if role not in ("admin", "vendedor"):
        return jsonify({"error": "Rol inválido. Usa 'admin' o 'vendedor'"}), 400

    if user_id == session.get("user_id") and role != "admin":
        return jsonify({"error": "No puedes quitarte tu propio rol de admin"}), 400

    ok = db.update_user_role(user_id, role)
    if not ok:
        return jsonify({"error": "Usuario no encontrado"}), 404
    return jsonify({"ok": True})


# --- Productos (protegidos) ---

@app.route("/api/products", methods=["GET"])
@login_required
def get_products():
    products = [serialize_product(p) for p in db.list_products()]
    return jsonify({"products": products})


@app.route("/api/products", methods=["POST"])
@login_required
def add_product():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    sku = (data.get("sku") or "").strip() or None

    if not name:
        return jsonify({"error": "El nombre del producto es obligatorio"}), 400
    if len(name) > 120:
        return jsonify({"error": "El nombre es demasiado largo (máx. 120)"}), 400

    try:
        quantity = int(data.get("quantity", 0))
        if quantity < 0:
            raise ValueError
    except (TypeError, ValueError):
        return jsonify({"error": "La cantidad debe ser un número entero >= 0"}), 400

    try:
        price = float(data.get("price", 0))
        if price < 0:
            raise ValueError
    except (TypeError, ValueError):
        return jsonify({"error": "El precio debe ser un número >= 0"}), 400

    product = db.create_product(name, sku, quantity, price)

    # Auditoría
    detail = f"Creado: name={product['name']}, sku={product['sku']}, qty={product['quantity']}, price={product['price']}"
    db.log_movement(
        product_id=product["id"],
        product_name=product["name"],
        user_id=session.get("user_id"),
        username=session.get("username", "desconocido"),
        action="created",
        detail=detail,
    )

    return jsonify({"product": serialize_product(product)}), 201


@app.route("/api/products/<int:product_id>", methods=["PUT"])
@login_required
def edit_product(product_id):
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    sku = (data.get("sku") or "").strip() or None

    if not name:
        return jsonify({"error": "El nombre del producto es obligatorio"}), 400
    if len(name) > 120:
        return jsonify({"error": "El nombre es demasiado largo (máx. 120)"}), 400

    try:
        quantity = int(data.get("quantity", 0))
        if quantity < 0:
            raise ValueError
    except (TypeError, ValueError):
        return jsonify({"error": "La cantidad debe ser un número entero >= 0"}), 400

    try:
        price = float(data.get("price", 0))
        if price < 0:
            raise ValueError
    except (TypeError, ValueError):
        return jsonify({"error": "El precio debe ser un número >= 0"}), 400

    existing = db.get_product_by_id(product_id)
    if not existing:
        return jsonify({"error": "Producto no encontrado"}), 404

    ok = db.update_product(product_id, name, sku, quantity, price)
    if not ok:
        return jsonify({"error": "Producto no encontrado"}), 404

    updated = db.get_product_by_id(product_id)

    # Auditoría
    detail = (
        f"Antes: name={existing['name']}, sku={existing['sku']}, qty={existing['quantity']}, price={existing['price']} | "
        f"Después: name={updated['name']}, sku={updated['sku']}, qty={updated['quantity']}, price={updated['price']}"
    )
    db.log_movement(
        product_id=product_id,
        product_name=updated["name"],
        user_id=session.get("user_id"),
        username=session.get("username", "desconocido"),
        action="updated",
        detail=detail,
    )

    return jsonify({"product": serialize_product(updated)})


@app.route("/api/products/<int:product_id>", methods=["DELETE"])
@role_required("admin")
def remove_product(product_id):
    existing = db.get_product_by_id(product_id)
    if not existing:
        return jsonify({"error": "Producto no encontrado"}), 404

    ok = db.delete_product(product_id)
    if not ok:
        return jsonify({"error": "Producto no encontrado"}), 404

    # Auditoría
    detail = f"Eliminado: name={existing['name']}, sku={existing['sku']}, qty={existing['quantity']}, price={existing['price']}"
    db.log_movement(
        product_id=product_id,
        product_name=existing["name"],
        user_id=session.get("user_id"),
        username=session.get("username", "desconocido"),
        action="deleted",
        detail=detail,
    )

    return jsonify({"ok": True})


# --- Movimientos / Auditoría ---

@app.route("/api/movements", methods=["GET"])
@login_required
def get_movements():
    limit = request.args.get("limit", "100")
    try:
        limit = max(1, min(int(limit), 200))
    except ValueError:
        limit = 100

    rows = db.list_movements(limit=limit)
    movements = []
    for m in rows:
        movements.append(
            {
                "id": m["id"],
                "product_id": m["product_id"],
                "product_name": m["product_name"],
                "user_id": m["user_id"],
                "username": m["username"],
                "action": m["action"],
                "detail": m["detail"],
                "created_at": m["created_at"].isoformat(sep=" ", timespec="seconds")
                if m.get("created_at")
                else None,
            }
        )
    return jsonify({"movements": movements})


@app.errorhandler(500)
def server_error(_e):
    return jsonify({"error": "Error interno del servidor"}), 500


if __name__ == "__main__":
    try:
        db.init_db()
        print("Conexión a MySQL OK.")
    except Exception as e:
        print("ADVERTENCIA: no se pudo conectar a MySQL al iniciar.")
        print(f"  Detalle: {e}")
        print("  Revisa tu archivo .env y que MySQL esté en ejecución.")

    app.run(debug=True, host="127.0.0.1", port=5000)
