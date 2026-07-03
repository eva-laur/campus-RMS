import Permission from "./permission.model.js";

/*
Tradeoffs:
- 5 minute TTL cache reduces Mongo hits
- cache auto refreshes after expiration
*/

const permissionCache = new Map();
const TTL = 5 * 60 * 1000;

export const checkPermissionFromDB = async (
  role,
  module,
  action
) => {
  const key = `${role}:${module}:${action}`;
  const cached = permissionCache.get(key);

  if (
    cached &&
    Date.now() - cached.timestamp < TTL
  ) {
    return cached.allowed;
  }

  const permission = await Permission.findOne({
    role,
    module,
    action,
  });

  const allowed = permission?.allowed || false;

  permissionCache.set(key, {
    allowed,
    timestamp: Date.now(),
  });

  return allowed;
};