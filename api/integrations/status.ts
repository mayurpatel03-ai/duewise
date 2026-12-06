import {
  handleIntegrationStatusRequest,
  type ServerRequestLike,
  type ServerResponseLike,
} from '../../server/chatHandler';

export default function handler(
  req: ServerRequestLike,
  res: ServerResponseLike
): void {
  handleIntegrationStatusRequest(req, res);
}
