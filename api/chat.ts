import {
  handleChatRequest,
  type ServerRequestLike,
  type ServerResponseLike,
} from '../server/chatHandler';

export default async function handler(
  req: ServerRequestLike,
  res: ServerResponseLike
): Promise<void> {
  await handleChatRequest(req, res);
}
