#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema, } from "@modelcontextprotocol/sdk/types.js";
import axios from "axios";
class JiraClient {
    client;
    config;
    constructor(config) {
        this.config = config;
        const auth = Buffer.from(`${config.email}:${config.apiToken}`).toString('base64');
        this.client = axios.create({
            baseURL: `https://${config.host}/rest/api/3`,
            headers: {
                'Authorization': `Basic ${auth}`,
                'Accept': 'application/json',
                'Content-Type': 'application/json',
            },
        });
    }
    async getIssue(issueKey) {
        const response = await this.client.get(`/issue/${issueKey}`);
        return response.data;
    }
    async searchIssues(jql, maxResults = 50) {
        const response = await this.client.post('/search/jql', {
            jql,
            maxResults,
            fields: ['summary', 'status', 'assignee', 'priority', 'issuetype', 'created', 'updated', 'description', 'labels', 'subtasks'],
        });
        return response.data.issues;
    }
    async getMyIssues(maxResults = 20) {
        return this.searchIssues('assignee = currentUser() ORDER BY updated DESC', maxResults);
    }
    async getProjectIssues(projectKey, maxResults = 50) {
        return this.searchIssues(`project = ${projectKey} ORDER BY updated DESC`, maxResults);
    }
    async addComment(issueKey, commentText) {
        await this.client.post(`/issue/${issueKey}/comment`, {
            body: {
                type: "doc",
                version: 1,
                content: [
                    {
                        type: "paragraph",
                        content: [
                            {
                                type: "text",
                                text: commentText,
                            },
                        ],
                    },
                ],
            },
        });
    }
    async updateIssue(issueKey, updates) {
        const fields = {};
        // Convert simple updates to JIRA API format
        if (updates.summary) {
            fields.summary = updates.summary;
        }
        if (updates.description) {
            // Convert description to Atlassian Document Format
            fields.description = {
                type: "doc",
                version: 1,
                content: [
                    {
                        type: "paragraph",
                        content: [
                            {
                                type: "text",
                                text: updates.description,
                            },
                        ],
                    },
                ],
            };
        }
        if (updates.assignee !== undefined) {
            fields.assignee = updates.assignee ? { accountId: updates.assignee } : null;
        }
        await this.client.put(`/issue/${issueKey}`, { fields });
    }
    async assignIssue(issueKey, accountId) {
        await this.client.put(`/issue/${issueKey}/assignee`, {
            accountId: accountId,
        });
    }
    async getCurrentUser() {
        const response = await this.client.get('/myself');
        return response.data;
    }
}
class JiraMCPServer {
    server;
    jiraClient = null;
    constructor() {
        this.server = new Server({
            name: "jira-mcp-server",
            version: "1.0.0",
        }, {
            capabilities: {
                tools: {},
            },
        });
        this.setupHandlers();
        this.setupErrorHandling();
    }
    initializeJiraClient() {
        const host = process.env.JIRA_HOST;
        const email = process.env.JIRA_EMAIL;
        const apiToken = process.env.JIRA_API_TOKEN;
        if (!host || !email || !apiToken) {
            throw new Error("Missing required environment variables: JIRA_HOST, JIRA_EMAIL, JIRA_API_TOKEN");
        }
        this.jiraClient = new JiraClient({ host, email, apiToken });
    }
    setupErrorHandling() {
        this.server.onerror = (error) => {
            console.error("[MCP Error]", error);
        };
        process.on("SIGINT", async () => {
            await this.server.close();
            process.exit(0);
        });
    }
    setupHandlers() {
        this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
            tools: [
                {
                    name: "fetch_jira_ticket",
                    description: "Fetch detailed information about a JIRA ticket by its key (e.g., AI-MCP-123). Returns ticket summary, description, status, assignee, priority, subtasks, and identifies development tasks.",
                    inputSchema: {
                        type: "object",
                        properties: {
                            ticketKey: {
                                type: "string",
                                description: "The JIRA ticket key (e.g., AI-MCP-123)",
                            },
                        },
                        required: ["ticketKey"],
                    },
                },
                {
                    name: "list_my_tickets",
                    description: "List all JIRA tickets assigned to the current user, sorted by most recently updated.",
                    inputSchema: {
                        type: "object",
                        properties: {
                            maxResults: {
                                type: "number",
                                description: "Maximum number of tickets to return (default: 20)",
                                default: 20,
                            },
                        },
                    },
                },
                {
                    name: "list_project_tickets",
                    description: "List all tickets for a specific project, sorted by most recently updated.",
                    inputSchema: {
                        type: "object",
                        properties: {
                            projectKey: {
                                type: "string",
                                description: "The project key (e.g., AI-MCP)",
                            },
                            maxResults: {
                                type: "number",
                                description: "Maximum number of tickets to return (default: 50)",
                                default: 50,
                            },
                        },
                        required: ["projectKey"],
                    },
                },
                {
                    name: "search_jira_tickets",
                    description: "Search JIRA tickets using JQL (JIRA Query Language). Useful for complex queries.",
                    inputSchema: {
                        type: "object",
                        properties: {
                            jql: {
                                type: "string",
                                description: "JQL query string (e.g., 'project = AI-MCP AND status = \"In Progress\"')",
                            },
                            maxResults: {
                                type: "number",
                                description: "Maximum number of tickets to return (default: 50)",
                                default: 50,
                            },
                        },
                        required: ["jql"],
                    },
                },
                {
                    name: "add_jira_comment",
                    description: "Add a comment to a JIRA ticket. Useful for documenting plans, updates, or implementation details.",
                    inputSchema: {
                        type: "object",
                        properties: {
                            ticketKey: {
                                type: "string",
                                description: "The JIRA ticket key (e.g., AM-1)",
                            },
                            comment: {
                                type: "string",
                                description: "The comment text to add (supports plain text and basic formatting)",
                            },
                        },
                        required: ["ticketKey", "comment"],
                    },
                },
                {
                    name: "update_jira_ticket",
                    description: "Update a JIRA ticket's fields such as description, summary, or assignee.",
                    inputSchema: {
                        type: "object",
                        properties: {
                            ticketKey: {
                                type: "string",
                                description: "The JIRA ticket key (e.g., AM-1)",
                            },
                            updates: {
                                type: "object",
                                description: "Fields to update (e.g., {summary: 'New title', description: 'New description'})",
                            },
                        },
                        required: ["ticketKey", "updates"],
                    },
                },
                {
                    name: "assign_jira_ticket",
                    description: "Assign a JIRA ticket to a user.",
                    inputSchema: {
                        type: "object",
                        properties: {
                            ticketKey: {
                                type: "string",
                                description: "The JIRA ticket key (e.g., AM-1)",
                            },
                            assigneeEmail: {
                                type: "string",
                                description: "Email of the user to assign (or 'me' for current user, or null to unassign)",
                            },
                        },
                        required: ["ticketKey"],
                    },
                },
            ],
        }));
        this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
            try {
                if (!this.jiraClient) {
                    this.initializeJiraClient();
                }
                const { name, arguments: args } = request.params;
                switch (name) {
                    case "fetch_jira_ticket": {
                        const { ticketKey } = args;
                        const issue = await this.jiraClient.getIssue(ticketKey);
                        // Parse the ticket to identify development tasks
                        const developmentTasks = this.extractDevelopmentTasks(issue);
                        // Format description - handle both string and rich text object formats
                        let description = "No description provided";
                        if (issue.fields.description) {
                            if (typeof issue.fields.description === 'string') {
                                description = issue.fields.description;
                            }
                            else if (typeof issue.fields.description === 'object') {
                                // For Atlassian Document Format (ADF)
                                description = JSON.stringify(issue.fields.description, null, 2);
                            }
                        }
                        const formattedResponse = {
                            key: issue.key,
                            type: issue.fields.issuetype.name,
                            summary: issue.fields.summary,
                            description: description,
                            status: issue.fields.status.name,
                            assignee: issue.fields.assignee?.displayName || "Unassigned",
                            priority: issue.fields.priority?.name || "No priority",
                            created: issue.fields.created,
                            updated: issue.fields.updated,
                            labels: issue.fields.labels || [],
                            subtasks: issue.fields.subtasks?.map(st => ({
                                key: st.key,
                                summary: st.fields.summary
                            })) || [],
                            developmentTasks: developmentTasks,
                        };
                        return {
                            content: [
                                {
                                    type: "text",
                                    text: `# JIRA Ticket: ${issue.key}\n\n` +
                                        `**Type:** ${formattedResponse.type}\n` +
                                        `**Summary:** ${formattedResponse.summary}\n` +
                                        `**Status:** ${formattedResponse.status}\n` +
                                        `**Assignee:** ${formattedResponse.assignee}\n` +
                                        `**Priority:** ${formattedResponse.priority}\n` +
                                        `**Labels:** ${formattedResponse.labels.join(', ') || 'None'}\n\n` +
                                        `## Description\n${formattedResponse.description}\n\n` +
                                        `${formattedResponse.subtasks.length > 0 ? `## Subtasks\n${formattedResponse.subtasks.map(st => `- [${st.key}] ${st.summary}`).join('\n')}\n\n` : ''}` +
                                        `## Identified Development Tasks\n${developmentTasks.length > 0 ? developmentTasks.map((task, idx) => `${idx + 1}. ${task}`).join('\n') : 'No specific development tasks identified. Review the description and subtasks above.'}\n\n` +
                                        `---\n` +
                                        `*Created:* ${new Date(formattedResponse.created).toLocaleString()}\n` +
                                        `*Last Updated:* ${new Date(formattedResponse.updated).toLocaleString()}`
                                },
                            ],
                        };
                    }
                    case "list_my_tickets": {
                        const { maxResults = 20 } = args;
                        const issues = await this.jiraClient.getMyIssues(maxResults);
                        const formattedList = issues.map(issue => `- **[${issue.key}]** ${issue.fields.summary} (${issue.fields.status.name})`).join('\n');
                        return {
                            content: [
                                {
                                    type: "text",
                                    text: `# My JIRA Tickets (${issues.length})\n\n${formattedList || 'No tickets found.'}`,
                                },
                            ],
                        };
                    }
                    case "list_project_tickets": {
                        const { projectKey, maxResults = 50 } = args;
                        const issues = await this.jiraClient.getProjectIssues(projectKey, maxResults);
                        const formattedList = issues.map(issue => `- **[${issue.key}]** ${issue.fields.summary} (${issue.fields.status.name}) - ${issue.fields.assignee?.displayName || 'Unassigned'}`).join('\n');
                        return {
                            content: [
                                {
                                    type: "text",
                                    text: `# Project ${projectKey} Tickets (${issues.length})\n\n${formattedList || 'No tickets found.'}`,
                                },
                            ],
                        };
                    }
                    case "search_jira_tickets": {
                        const { jql, maxResults = 50 } = args;
                        const issues = await this.jiraClient.searchIssues(jql, maxResults);
                        const formattedList = issues.map(issue => `- **[${issue.key}]** ${issue.fields.summary} (${issue.fields.status.name}) - ${issue.fields.assignee?.displayName || 'Unassigned'}`).join('\n');
                        return {
                            content: [
                                {
                                    type: "text",
                                    text: `# Search Results (${issues.length})\n\nQuery: \`${jql}\`\n\n${formattedList || 'No tickets found.'}`,
                                },
                            ],
                        };
                    }
                    case "add_jira_comment": {
                        const { ticketKey, comment } = args;
                        await this.jiraClient.addComment(ticketKey, comment);
                        return {
                            content: [
                                {
                                    type: "text",
                                    text: `✅ Successfully added comment to ticket ${ticketKey}`,
                                },
                            ],
                        };
                    }
                    case "update_jira_ticket": {
                        const { ticketKey, updates } = args;
                        await this.jiraClient.updateIssue(ticketKey, updates);
                        const updatedFields = Object.keys(updates).join(', ');
                        return {
                            content: [
                                {
                                    type: "text",
                                    text: `✅ Successfully updated ticket ${ticketKey}\nUpdated fields: ${updatedFields}`,
                                },
                            ],
                        };
                    }
                    case "assign_jira_ticket": {
                        const { ticketKey, assigneeEmail } = args;
                        let accountId = null;
                        if (assigneeEmail === 'me') {
                            const currentUser = await this.jiraClient.getCurrentUser();
                            accountId = currentUser.accountId;
                        }
                        else if (assigneeEmail && assigneeEmail !== 'null') {
                            // For simplicity, we'll use the email directly
                            // In production, you'd want to search for the user first
                            accountId = assigneeEmail;
                        }
                        await this.jiraClient.assignIssue(ticketKey, accountId);
                        return {
                            content: [
                                {
                                    type: "text",
                                    text: accountId
                                        ? `✅ Successfully assigned ticket ${ticketKey} to ${assigneeEmail}`
                                        : `✅ Successfully unassigned ticket ${ticketKey}`,
                                },
                            ],
                        };
                    }
                    default:
                        throw new Error(`Unknown tool: ${name}`);
                }
            }
            catch (error) {
                return {
                    content: [
                        {
                            type: "text",
                            text: `Error: ${error.message}\n\nDetails: ${error.response?.data ? JSON.stringify(error.response.data, null, 2) : 'No additional details'}`,
                        },
                    ],
                    isError: true,
                };
            }
        });
    }
    extractDevelopmentTasks(issue) {
        const tasks = [];
        const text = `${issue.fields.summary} ${issue.fields.description || ''}`.toLowerCase();
        // Look for common development task patterns
        const patterns = [
            /create|add|implement|build|develop/i,
            /update|modify|change|refactor/i,
            /fix|resolve|debug|patch/i,
            /delete|remove/i,
            /test|validate|verify/i,
            /document|write documentation/i,
            /integrate|connect/i,
            /optimize|improve|enhance/i,
        ];
        // Extract subtasks as development tasks
        if (issue.fields.subtasks && issue.fields.subtasks.length > 0) {
            issue.fields.subtasks.forEach(subtask => {
                tasks.push(`[${subtask.key}] ${subtask.fields.summary}`);
            });
        }
        // Extract bullet points or numbered lists from description
        if (issue.fields.description) {
            // Handle both plain string and rich text object format
            const descText = typeof issue.fields.description === 'string'
                ? issue.fields.description
                : JSON.stringify(issue.fields.description);
            const lines = descText.split('\n');
            lines.forEach(line => {
                const trimmed = line.trim();
                if (trimmed.match(/^[-*•]\s+/) || trimmed.match(/^\d+\.\s+/)) {
                    tasks.push(trimmed.replace(/^[-*•]\s+/, '').replace(/^\d+\.\s+/, ''));
                }
            });
        }
        // If no specific tasks found, provide general guidance based on issue type
        if (tasks.length === 0) {
            const issueType = issue.fields.issuetype.name.toLowerCase();
            if (issueType.includes('bug')) {
                tasks.push('Investigate and identify the root cause of the bug');
                tasks.push('Implement a fix for the identified issue');
                tasks.push('Add tests to prevent regression');
            }
            else if (issueType.includes('story') || issueType.includes('feature')) {
                tasks.push('Review requirements and acceptance criteria');
                tasks.push('Design and implement the solution');
                tasks.push('Write tests for the new functionality');
            }
            else {
                tasks.push('Analyze the ticket requirements');
                tasks.push('Implement the requested changes');
            }
        }
        return tasks;
    }
    async run() {
        const transport = new StdioServerTransport();
        await this.server.connect(transport);
        console.error("JIRA MCP Server running on stdio");
    }
}
const server = new JiraMCPServer();
server.run().catch(console.error);
