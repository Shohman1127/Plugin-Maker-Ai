# JDK + Maven are included so the optional compile check (BUILD_CHECK=true) can build plugins.
FROM maven:3.9-eclipse-temurin-21 AS jdk

FROM node:22-bookworm-slim
COPY --from=jdk /opt/java/openjdk /opt/java/openjdk
COPY --from=jdk /usr/share/maven /usr/share/maven
ENV JAVA_HOME=/opt/java/openjdk \
    PATH="/opt/java/openjdk/bin:/usr/share/maven/bin:${PATH}" \
    MAVEN_OPTS="-Xmx320m" \
    NODE_ENV=production

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY lib ./lib
COPY public ./public
EXPOSE 3000
CMD ["node", "server.js"]
