FROM node:22

WORKDIR /app

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY backend/ ./

# Generate the client into /app/generated/prisma inside the image.
# A placeholder URL is sufficient for generation; the client does not connect.
RUN DATABASE_URL="postgresql://prisma:generate@localhost:5432/prisma" npm run prisma:generate

EXPOSE 3000

CMD ["sh", "-c", "npm run prisma:deploy && npm start"]
