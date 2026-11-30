# My Own AI — website starter

A browser-based chat website with:
- Free hosted LLM routing through OpenRouter's `openrouter/free`
- Optional web research using Tavily Search
- Conversation history saved in this browser's localStorage
- ChatGPT-inspired responsive interface and light/dark theme

## Important
This is a personal learning project, not ChatGPT or an OpenAI model. Free model capacity, response quality, and availability can vary. OpenRouter's free models are rate-limited. Tavily's free Researcher plan currently advertises 1,000 search credits/month. If web research is enabled, this app performs one basic search per user message.

API keys are kept on the server in Vercel environment variables. Never put API keys in `app.js`, `index.html`, or any public frontend file.

## Set up without CMD or PowerShell

### 1. Create free API accounts
1. Create an OpenRouter account at https://openrouter.ai/
2. Create an API key at https://openrouter.ai/keys
3. Create a Tavily account at https://tavily.com/
4. Get a Tavily API key from https://app.tavily.com/

OpenRouter offers free model access, subject to rate limits. Tavily's free plan currently includes 1,000 API credits/month, subject to its terms and limits.

### 2. Put these files on GitHub using the website
1. Sign in at https://github.com/
2. Create a new **public or private** repository, e.g. `my-own-ai`.
3. Use **Add file → Upload files**.
4. Upload `index.html`, `stylee7.css`, `app.js`, `README.md`, and the `api` folder containing `chat.js`.
5. Commit the files to the `main` branch.

### 3. Deploy through Vercel dashboard
1. Sign in at https://vercel.com/
2. Choose **Add New → Project** and import your GitHub repository.
3. Framework preset: **Other**. Root directory: `./`.
4. Before or after deployment, open **Project → Settings → Environment Variables**.
5. Add:
   - `OPENROUTER_API_KEY` = your OpenRouter key
   - `TAVILY_API_KEY` = your Tavily key
6. Save the variables and redeploy the project.

Vercel will provide a website URL. Open it in your browser. No local terminal is required.

## How it works
- `index.html`, `stylee7.css`, `app.js`: frontend website.
- `api/chat.js`: serverless backend. It searches Tavily (if enabled), sends the conversation and search snippets to OpenRouter, and returns the answer and source links.
- Browser chat history is saved only in that browser. It is not synced across devices.

## Troubleshooting
- **AI service is not configured**: add `OPENROUTER_API_KEY` in Vercel Environment Variables, then redeploy.
- **Missing Tavily search**: add `TAVILY_API_KEY`. The AI can still answer from model knowledge without it.
- **Free model unavailable / rate limit**: retry later; free model capacity varies.
- **404 on /api/chat**: make sure `api/chat.js` is in the repository root's `api` folder and redeploy.
- **Do not share API keys** or paste them into public GitHub files.
