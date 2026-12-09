# Forum deployment

Target: https://overtuned.org/forum

Create a separate Cloudflare D1 database and bind it as FORUM_DB. Apply forum/schema.sql to that database only. Build using node scripts/build.mjs. Deploy to a staging Worker first. Verify existing order and admin routes, forum search, escaping, and database isolation. Do not deploy until authentication and posting are implemented and tested. Configure Google OAuth callback https://overtuned.org/forum/auth/callback and store client secrets only in runtime secrets. Verify trusted admin authentication and configure WAF rate limits. Keep main unchanged until review.
