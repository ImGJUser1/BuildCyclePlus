# backend/Dockerfile

# Use official Node.js LTS image
FROM node:18-alpine

# Create app directory
WORKDIR /usr/src/app

# Install dependencies
COPY package*.json ./
RUN npm install --production

# Copy source files
COPY . .

# Expose port
EXPOSE 8080

# Start the backend server
CMD ["node", "index.js"]
