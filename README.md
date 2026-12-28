# Fleet Manager

**Fleet Management & Operations Platform**

Fleet Manager is a web-based fleet management application designed to provide a centralized platform for fleet operations, monitoring and administrative management.

## Project Overview

| Detail | Information |
|---|---|
| Project Name | Fleet Manager |
| Repository | `cubecorpsol/fleet` |
| Frontend | `fleet-mpa/` |
| Backend | `backend/` |
| Backend Runtime | Node.js |
| Backend Framework | Express.js |
| Database | Firebase Cloud Firestore |
| Authentication / Admin SDK | Firebase Admin SDK |
| Hosting – Frontend | Vercel |
| Hosting – Backend | Render |

## Live Deployment

| Component | URL |
|---|---|
| Web Application | https://fleet.nithilinnovations.com |
| Backend API | https://fleet-et66.onrender.com |

Backend health endpoint:

`https://fleet-et66.onrender.com/health`

## Technology Stack

### Frontend
- Web application located in `fleet-mpa/`
- Deployed through Vercel
- HTTPS-based frontend hosting
- Communicates with the backend API

### Backend
- Node.js
- Express.js
- Firebase Admin SDK
- Firebase Cloud Firestore
- CORS
- dotenv
- Web Push (`web-push`)

### Infrastructure
- GitHub – Source code management
- Vercel – Frontend deployment
- Render – Backend hosting
- Firebase – Database and administrative services

## Project Structure

```text
fleet/
│
├── backend/
│   ├── config/
│   │   └── firebase.js
│   ├── server.js
│   ├── package.json
│   └── package-lock.json
│
├── fleet-mpa/
│   └── Frontend application
│
├── render.yaml
├── PUSH-SETUP.md
├── README.md
└── .gitignore
```

## System Architecture

```text
             USERS
               |
               v
     Fleet Manager Web App
               |
          Vercel Hosting
               |
               | HTTPS / API
               v
       Express.js Backend
               |
        Firebase Admin SDK
               |
               v
       Firebase Firestore
               |
               v
        Application Data
```

## Backend Configuration

### Backend deployment

The backend is hosted on Render.

| Configuration | Value |
|---|---|
| Runtime | Node.js |
| Root Directory | `backend` |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Health Check | `/health` |
| Deployment Branch | `main` |

### Environment Variables

Configure the following in Render Environment.
