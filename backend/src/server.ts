import { createApp } from "./app";

const app = createApp();

app
  .listen({
    host: process.env.HOST || "127.0.0.1",
    port: Number(process.env.PORT || 3000)
  })
  .catch((error) => {
    app.log.error(error);
    process.exit(1);
  });
