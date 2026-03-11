FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache postgresql-client

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 5000

CMD ["sh", "-c", "npm install --no-audit --no-fund && until PGPASSWORD=\"$DB_PASSWORD\" pg_isready -h \"$DB_HOST\" -p \"$DB_PORT\" -U \"$DB_USER\" -d \"$DB_NAME\"; do echo 'Waiting for Postgres...'; sleep 2; done; npm run dev"]
