# Lingo

Kisi Gemini / API key ki zaroorat nahi. Node.js 22.18+ chahiye.

    npm install
    npm run dev

Browser mein http://localhost:3000 kholein. Test ke liye meeting link doosre tab mein kholein.

- Doosre device se camera sirf HTTPS par chalega (deploy karein ya tunnel use karein).
- Production: `npm run build`, phir environment variable `NODE_ENV=production` set karke `npm start`.
- Sirf STUN hai; kuch mobile/office networks par video ke liye TURN server lagana parega.
- Captions Chrome/Edge mein chalte hain.
