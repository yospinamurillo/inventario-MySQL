import os
import mysql.connector
from dotenv import load_dotenv

load_dotenv()


def get_connection():
    """Conexión a MySQL usando variables de entorno."""
    return mysql.connector.connect(
        host=os.getenv("DB_HOST", "localhost"),
        port=int(os.getenv("DB_PORT", "3306")),
        user=os.getenv("DB_USER", "root"),
        password=os.getenv("DB_PASSWORD", ""),
        database=os.getenv("DB_NAME", "inventario_app"),
    )


def init_db():
    conn = get_connection()
    conn.close()


# --- Usuarios ---

def create_user(username, password_hash, role="admin"):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            "INSERT INTO users (username, password_hash, role) VALUES (%s, %s, %s)",
            (username, password_hash, role),
        )
        conn.commit()
        return cur.lastrowid
    finally:
        conn.close()


def get_user_by_username(username):
    conn = get_connection()
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT id, username, password_hash, role, created_at FROM users WHERE username = %s",
            (username,),
        )
        return cur.fetchone()
    finally:
        conn.close()


def count_users():
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("SELECT COUNT(*) FROM users")
        row = cur.fetchone()
        return int(row[0]) if row else 0
    finally:
        conn.close()


def list_users():
    conn = get_connection()
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT id, username, role, created_at FROM users ORDER BY created_at DESC"
        )
        return cur.fetchall()
    finally:
        conn.close()


def update_user_role(user_id, role):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("UPDATE users SET role = %s WHERE id = %s", (role, user_id))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def list_products():
    conn = get_connection()
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute(
            """
            SELECT id, name, sku, quantity, price, created_at
            FROM products
            ORDER BY created_at DESC
            """
        )
        return cur.fetchall()
    finally:
        conn.close()


def create_product(name, sku, quantity, price):
    conn = get_connection()
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute(
            """
            INSERT INTO products (name, sku, quantity, price)
            VALUES (%s, %s, %s, %s)
            """,
            (name, sku, quantity, price),
        )
        conn.commit()
        new_id = cur.lastrowid
        cur.execute(
            "SELECT id, name, sku, quantity, price, created_at FROM products WHERE id = %s",
            (new_id,),
        )
        return cur.fetchone()
    finally:
        conn.close()


def get_product_by_id(product_id):
    conn = get_connection()
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute(
            "SELECT id, name, sku, quantity, price, created_at FROM products WHERE id = %s",
            (product_id,),
        )
        return cur.fetchone()
    finally:
        conn.close()


def update_product(product_id, name, sku, quantity, price):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            UPDATE products
            SET name = %s, sku = %s, quantity = %s, price = %s
            WHERE id = %s
            """,
            (name, sku, quantity, price, product_id),
        )
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def delete_product(product_id):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM products WHERE id = %s", (product_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


# --- Movimientos / Auditoría ---

def log_movement(product_id, product_name, user_id, username, action, detail):
    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO movements (product_id, product_name, user_id, username, action, detail)
            VALUES (%s, %s, %s, %s, %s, %s)
            """,
            (product_id, product_name, user_id, username, action, detail),
        )
        conn.commit()
        return cur.lastrowid
    finally:
        conn.close()


def list_movements(limit=100):
    conn = get_connection()
    try:
        cur = conn.cursor(dictionary=True)
        cur.execute(
            """
            SELECT id, product_id, product_name, user_id, username, action, detail, created_at
            FROM movements
            ORDER BY created_at DESC
            LIMIT %s
            """,
            (int(limit),),
        )
        return cur.fetchall()
    finally:
        conn.close()
