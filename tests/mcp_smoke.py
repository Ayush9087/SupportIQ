"""Handshake with an isolated stdio server and invoke all three read-only tools."""
import asyncio
import os
import sys
from uuid import uuid4
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

async def run():
    env = dict(os.environ,APP_MODE="demo",EMBEDDINGS="off",SUPPORTIQ_DEMO_DB=f".local/mcp-{uuid4()}.sqlite",MCP_OWNER_ID="demo-0")
    params=StdioServerParameters(command=sys.executable,args=["-m","backend.mcp_server"],env=env)
    async with stdio_client(params) as (reader,writer):
        async with ClientSession(reader,writer) as client:
            await client.initialize()
            names={tool.name for tool in (await client.list_tools()).tools}
            assert names=={"lookup_order","search_policies","ticket_status"}
            for tool,options,expected in [
                ("lookup_order",{"order_id":"ORD1024"},"Studio Wireless"),
                ("search_policies",{"question":"return"},"packaging"),
                ("ticket_status",{"ticket_id":"T-missing"},"not found")]:
                res=await client.call_tool(tool,options)
                assert not res.isError and expected in str(res.content)
            print("MCP handshake and three tool calls passed.")
asyncio.run(run())
