// 后端实操本地实验环境（Docker Compose）：供 MySQL、Redis、微服务章节复用。
export const BACKEND_DOCKER_COMPOSE=`services:
  mysql:
    image: mysql:8.4
    container_name: be-lab-mysql
    environment:
      MYSQL_ROOT_PASSWORD: lab_password
      MYSQL_DATABASE: shop
    ports:
      - "3306:3306"
    command: --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci

  redis:
    image: redis:7-alpine
    container_name: be-lab-redis
    ports:
      - "6379:6379"`;

export const BACKEND_MYSQL_ONLY_CMD=`docker run -d --name be-lab-mysql \\
  -e MYSQL_ROOT_PASSWORD=lab_password \\
  -e MYSQL_DATABASE=shop \\
  -p 3306:3306 mysql:8.4`;

export const BACKEND_REDIS_ONLY_CMD=`docker run -d --name be-lab-redis -p 6379:6379 redis:7-alpine`;
