# Quick Setup Guide for JIRA MCP Server

## 🚀 Quick Start (5 minutes)

### Step 1: Get Your JIRA API Token (2 minutes)

1. Open: https://id.atlassian.com/manage-profile/security/api-tokens
2. Click **"Create API token"**
3. Name it: `Cursor MCP Server`
4. **Copy the token** (you won't see it again!)

### Step 2: Update Your Configuration (1 minute)

Open the file: `~/.cursor/mcp.json`

Replace the placeholders:

```json
{
  "mcpServers": {
    "jira": {
      "command": "node",
      "args": [
        "/Users/adamisrael/git-projects/heatwave-dashboard/jira-mcp-server/dist/index.js"
      ],
      "env": {
        "JIRA_HOST": "gieman.atlassian.net",
        "JIRA_EMAIL": "REPLACE_WITH_YOUR_EMAIL",
        "JIRA_API_TOKEN": "REPLACE_WITH_YOUR_TOKEN"
      }
    }
  }
}
```

**Required Changes:**
- `JIRA_EMAIL`: Your JIRA login email (e.g., `john@example.com`)
- `JIRA_API_TOKEN`: The token you just created

### Step 3: Restart Cursor (30 seconds)

1. Close Cursor completely
2. Reopen Cursor
3. Wait for it to fully load

### Step 4: Test It! (1 minute)

In Cursor's AI chat, try:

```
List all tickets in the AI-MCP project
```

or

```
Show me my JIRA tickets
```

If you see a list of tickets, you're all set! 🎉

## ✅ What You Can Do Now

### Read Operations

#### Fetch Individual Tickets
```
Fetch JIRA ticket AM-1 and explain what needs to be implemented
```

#### List Your Work
```
What are my current JIRA tickets?
```

#### Search with JQL
```
Search JIRA for: project = AI-MCP AND status = "In Progress"
```

#### Integrated Development
```
Fetch ticket AM-1 and implement the database changes it describes
```

### Write Operations

#### Add Comments
```
Add a comment to AM-1: "Started implementation of Phase 1"
```

#### Update Tickets
```
Update the description of ticket AM-1 with detailed technical specs
```

#### Assign Tickets
```
Assign ticket AM-1 to me
```

#### Document Progress
```
Add this implementation roadmap as a comment to ticket AM-1
```

## 🔧 Troubleshooting

### "Authentication failed"
- Double-check your email is correct
- Verify the API token (create a new one if needed)
- Make sure you copied the entire token

### "Server not responding"
- Did you restart Cursor?
- Check the path in `mcp.json` is correct
- Look in Cursor's dev console: Help > Toggle Developer Tools

### "Ticket not found"
- Verify the ticket key format (e.g., `AI-MCP-123` not `AIMCP-123`)
- Ensure you have permission to view that ticket
- Check the ticket exists in JIRA

## 🎯 Your Project Configuration

- **JIRA URL**: https://gieman.atlassian.net/
- **Project Key**: `AI-MCP`
- **Server Location**: `/Users/adamisrael/git-projects/heatwave-dashboard/jira-mcp-server/`

## 📝 Example Ticket Keys

Based on your project:
- `AI-MCP-1`, `AI-MCP-2`, `AI-MCP-3`, etc.

Always use the full key with the project prefix.

## 🔐 Security Reminder

- **Never commit** `~/.cursor/mcp.json` to git
- Keep your API token secret
- Revoke tokens you don't use anymore
- You can create multiple tokens for different tools

---

**Need help?** Check the full README.md for detailed documentation.

