import express from 'express';
import cors from 'cors';
import Config from './config';

const app = express();

app.use(cors());
app.use(express.json());

app.listen(Config.PORT, () => {
  console.log(`Server is running on port ${Config.PORT}`);
});