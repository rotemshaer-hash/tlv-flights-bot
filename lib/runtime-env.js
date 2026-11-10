// Deployment identity comes from the trusted Functions context, not build-only env.
export function runtimeEnv(context, fallback=process.env) {
 const keys=['TELEGRAM_BOT_TOKEN','TELEGRAM_BOT_TOKEN_NEXT','WEBHOOK_SECRET','BOT_DELIVERY_ENABLED','NOTIFICATIONS_ENABLED','OFFERS_ENABLED','SETUP_ADMIN_KEY','ADMIN_API_KEY','URL','CONTEXT'];
 const env={...fallback};
 for(const key of keys)env[key]=globalThis.Netlify?.env?.get(key) ?? fallback[key];
 if(context)env.CONTEXT=context.deploy?.context;
 if(context?.site?.url)env.URL=context.site.url;
 return env;
}
