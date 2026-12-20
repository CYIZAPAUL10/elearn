# Deploying RATA Academy
Website: Vercel (Frankfurt). API and worker: Render (Frankfurt). Database: Neon (Frankfurt).
Address: https://academy.rata.rw. Emails: no-reply@academy.rata.rw through Resend.
## 0. Before you start
- Neon: use a separate production database (a new project, or a new branch) so test data never reaches real learners.
  Turn off "scale to zero" (suspend after inactivity) on the production compute.
  DATABASE_URL = the pooled connection string. DIRECT_URL = the direct (not pooled) string.
- Create a new CSRF_SECRET (32 characters or more). The SAME value goes into Render (API and worker) and Vercel.
- Keep AT_OPT_IN_ENABLED=false until the NGO's legal adviser has approved the consent text.
## 1. Render (API and worker)
1. Render dashboard > New > Blueprint > pick the GitHub repo > it reads render.yaml.
2. Fill in every secret it asks for (DATABASE_URL, DIRECT_URL, CSRF_SECRET, RESEND_API_KEY, the three CLOUDINARY values, the two GOOGLE values).
3. First deploy runs "npm run db:deploy" (the database migrations) before the API starts.
4. Open the API service > Settings > Custom Domains > add api.academy.rata.rw. Render shows the DNS record to add.
5. Check the logs: the API says it is listening, the worker says "Worker started".
## 2. Vercel (website)
1. Vercel > Add New > Project > import the GitHub repo.
2. Root Directory: frontend. Framework: Next.js. Node.js version: 22.
3. Environment variables (Production):
   - BACKEND_URL = https://api.academy.rata.rw
   - WEB_ORIGIN = https://academy.rata.rw
   - CSRF_SECRET = the same value as on Render
   (these are the only values the website reads; Vercel sets NODE_ENV itself)
4. Settings > Domains > add academy.rata.rw. Vercel shows the DNS record to add.
5. Deploy. Vercel needs the Pro plan (or its nonprofit support) for an organisation's live site: check its terms.
## 3. DNS records (add where rata.rw is managed)
| Name | Type | Value |
| academy | CNAME | the value Vercel shows (usually cname.vercel-dns.com) |
| api.academy | CNAME | the Render hostname of rata-academy-api (shown in Render) |
| the Resend records | TXT / MX | the exact records Resend shows for academy.rata.rw (DKIM, SPF, optional DMARC) |
Wait until Vercel, Render and Resend each show "verified". HTTPS certificates are issued automatically.
## 4. Other services
- Resend: Domains > add academy.rata.rw > add its DNS records > Verify.
- Google sign-in: add this authorised redirect URI: https://academy.rata.rw/api/auth/google/callback (path confirmed in the backend code).
- Cloudinary: nothing changes. Allowed domains stay as they are.
## 5. First admin
After the first deploy, make the first admin from your own computer against the PRODUCTION database
(set DATABASE_URL and DIRECT_URL for that one command only, then close the window):
  cd backend
  npm run admin:make
Never save the production connection strings in a file in the repository.
## 6. Smoke tests (do these by hand)
1. https://academy.rata.rw opens with a padlock, and http redirects to https.
2. Register, sign in, sign out. A password reset email arrives from no-reply@academy.rata.rw.
3. Enrol in the demo course, finish a lesson, pass a quiz, open the certificate and download its PDF.
4. Studio: create a course, upload a cover picture and a video, design a certificate.
5. Rate limits count per person: five wrong sign-ins from one phone must not lock out a second person on another network.
6. Run the load test against the live site only after steps 1 to 5 pass.
## 7. Rolling back
- Vercel: Deployments > pick the last good one > Promote to Production.
- Render: the service > Events > Rollback to the last good deploy.
- A database change cannot be undone by rolling back code. Take a Neon backup (branch or restore point) before each migration.