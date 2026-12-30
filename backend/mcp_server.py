"""Private stdio tools. Customer identity is fixed at launch, never model-selected."""

import os
from mcp.server.fastmcp import FastMCP
from . import db, search

mcp = FastMCP("SupportIQ")
OWNER = os.environ.get("MCP_OWNER_ID", "" if db.CLOUD else "demo-0")


@mcp.tool()
def lookup_order(order_id: str) -> dict:
    """Check the connected customer's order by its ORD number."""
    with db.connect() as c:
        return db.order(c, OWNER, order_id.strip("#").upper()) or {
            "error": "Order not found"
        }


@mcp.tool()
def search_policies(question: str) -> list:
    """Find up to three relevant policy excerpts with document titles."""
    return search.find(question)


@mcp.tool()
def ticket_status(ticket_id: str) -> dict:
    """Read a support ticket owned by the connected customer."""
    with db.connect() as c:
        return c.one(
            "select status,note from tickets where owner=? and id=?", OWNER, ticket_id
        ) or {"error": "Ticket not found"}


if __name__ == "__main__":
    if not OWNER:
        raise RuntimeError("Set MCP_OWNER_ID to the verified customer's account ID.")
    db.setup()
    search.index()
    mcp.run(transport="stdio")
