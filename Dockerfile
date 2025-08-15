FROM nginx:alpine
WORKDIR /usr/share/nginx/html
RUN rm -f ./*
COPY . .
EXPOSE 80

