import jwt from "jsonwebtoken";
import User from "../modules/users/users.model.js";
import TokenBlacklist from "../modules/users/token-blacklist.model.js";
import { checkPermissionFromDB } from "../modules/permissions/permission.service.js";

/*
Tradeoffs:
- Permission checks come from MongoDB instead of hardcoded routes.
- In-memory cache avoids repeated DB reads.
- If permissions change, cache refreshes after 5 minutes.
*/

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      token = req.headers.authorization.split(" ")[1];

      const isBlacklisted = await TokenBlacklist.findOne({ token });

      if (isBlacklisted) {
        return res.status(401).json({
          message:
            "Token has been invalidated. Please log in again.",
        });
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      req.user = await User.findById(decoded.id).select("-password");

      if (!req.user) {
        return res.status(401).json({
          message: "User no longer exists",
        });
      }

      next();
    } catch (error) {
      return res.status(401).json({
        message: "Not authorized",
      });
    }
  } else {
    return res.status(401).json({
      message: "No token provided",
    });
  }
};

const checkPermission = (module, action) => {
  return async (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          message: "Authentication required",
        });
      }

      const allowed = await checkPermissionFromDB(
        req.user.role,
        module,
        action
      );

      if (!allowed) {
        return res.status(403).json({
          message: "Access denied",
        });
      }

      next();
    } catch (error) {
      console.error(error);

      return res.status(500).json({
        message: "Permission check failed",
      });
    }
  };
};

export { protect, checkPermission };
export default protect;