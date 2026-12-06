# Ask Desk

A customer support chat product: businesses embed a widget on their site, and their visitors get answers from the business's own knowledge or from a human.

## Tenancy and people

**Workspace**:
The tenant: one business's widget, knowledge, conversations, and team. A user belongs to exactly one Workspace.
_Avoid_: Organization, business, account, tenant

**Teammate**:
A logged-in human who answers Conversations for a Workspace.
_Avoid_: Agent, operator, support rep, user

**Owner**:
The Teammate role that created and administers a Workspace.
_Avoid_: Admin

**Visitor**:
An anonymous person chatting through the widget, identified only by a token persisted in their browser.
_Avoid_: Customer, user, end user, lead

**Assistant**:
The AI that replies to Visitors using only the Workspace's knowledge.
_Avoid_: Agent, AI agent, bot, chatbot

**Invite**:
An Owner's offer, tied to one email address, for that person to join the Workspace as a Teammate.

**Allowed domain**:
A website domain the Owner has approved to load the Workspace's widget.
_Avoid_: Whitelist, origin

## Knowledge

**Document**:
A file uploaded to a Workspace as knowledge for the Assistant.
_Avoid_: File, source, knowledge base article, doc

**Passage**:
A section of a Document that the Assistant can retrieve and answer from; shown to Teammates under each Assistant reply.
_Avoid_: Chunk, snippet, citation

## Conversations

**Conversation**:
One thread between a Visitor and a Workspace, from first message to Closed. A Visitor may have many; a message after Close starts a new one.
_Avoid_: Chat, ticket, thread, session

**Inbox**:
The Teammates' list of a Workspace's Conversations.
_Avoid_: Queue, tickets

**AI answering**:
The default Conversation state, in which the Assistant replies.

**Waiting**:
The Conversation state after the Assistant can't answer or the Visitor asks for a human; no one has taken over yet.
_Avoid_: Pending, escalated, queued

**Human**:
The Conversation state entered on any Teammate reply; the Assistant no longer replies. Never returns to AI answering.

**Handling Teammate**:
The first Teammate to reply in a Conversation, shown to other Teammates as the one handling it.
_Avoid_: Assignee, owner (of a conversation)

**Closed**:
The terminal Conversation state, set by a Teammate or after 24 hours of inactivity. Never reopened.
_Avoid_: Resolved, archived

**Handoff**:
The transition of a Conversation from AI answering to Waiting.
_Avoid_: Escalation, transfer

**AI-resolved**:
A Conversation that reached Closed without any Teammate reply.

## Message intents

**Support question**:
A Visitor message about the Workspace's product or business, answered from knowledge or handed off if nothing relevant is found.

**Small talk**:
Greetings and pleasantries ("hi", "thanks"), answered with a short canned reply.

**Human request**:
A Visitor message asking for a person or expressing frustration with the Assistant; triggers Handoff.

**Off-topic**:
Anything unrelated to the Workspace, including prompt-injection attempts and competitor questions; politely declined.
