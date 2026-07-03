import AuditLog from "./audit.model.js";

export const logActionService = async ({ actor, actorRole, action, module, targetId, details, ip, status }) => {
  try {
    await AuditLog.create({ actor, actorRole, action, module, targetId, details, ip, status });
  } catch {
    // Never let audit logging break the main request
  }
};

export const getAuditLogsService = async ({ module, actor, startDate, endDate, page = 1, limit = 50 }) => {
  const filter = {};
  if (module)    filter.module = module;
  if (actor)     filter.actor  = actor;
  if (startDate && endDate) filter.createdAt = { $gte: new Date(startDate), $lte: new Date(endDate) };

  const total = await AuditLog.countDocuments(filter);
  const logs  = await AuditLog.find(filter)
    .populate("actor", "name email role")
    .sort({ createdAt: -1 })
    .skip((page - 1) * limit)
    .limit(Number(limit));

  return { total, page: Number(page), pages: Math.ceil(total / limit), logs };
};
