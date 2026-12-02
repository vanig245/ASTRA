from langchain_core.tools import tool
import mysql.connector
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma


def lookup_order(order_id: str, customer_email: str) -> str:
    """Ownership-checked order lookup. Called by billing_node, never by the LLM directly."""
    if not customer_email:
        return "The customer is not verified. Ask them to provide their account email first."
    connection = cursor = None
    try:
        connection = mysql.connector.connect(
            host="127.0.0.1", user="root", database="astra_db", port=3306
        )
        cursor = connection.cursor(dictionary=True)
        cursor.execute(
            "SELECT * FROM orders WHERE order_id = %s AND customer_email = %s;",
            (order_id, customer_email),
        )
        record = cursor.fetchone()
        if record:
            return (
                f"Order ID: {record['order_id']}\n"
                f"Status: {record['status']}\n"
                f"Estimated Delivery: {record['estimated_delivery']}\n"
                f"Tracking URL: {record['tracking_url']}"
            )
        return f"No order {order_id} was found on your account."
    except Exception as e:
        print(f"MySQL error: {e}")
        return "The order system is temporarily unavailable. Please try again shortly."
    finally:
        if cursor: cursor.close()
        if connection and connection.is_connected(): connection.close()


@tool
def get_order_status(order_id: str) -> str:
    """Fetch order status, estimated delivery and tracking URL for an order ID."""
    return "schema only; executed through lookup_order"


embedding_model = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
chromadb = Chroma(persist_directory="./chroma_db", embedding_function=embedding_model)


@tool
def search_kb(query: str) -> str:
    """
    Use this tool to search the technical knowledge base for troubleshooting steps,
    repair costs, or product manuals.
    """
    results = chromadb.similarity_search(query, k=2)

    if not results:
        return "no documentation found related to it"

    total_texts = ""
    for i in results:
        total_texts += i.page_content + "\n\n"
    return total_texts


if __name__ == "__main__":
    print(lookup_order("010", "vani@example.com"))
    print(lookup_order("010", "other@example.com"))
    print(search_kb.invoke({"query": "how do i get refund"}))