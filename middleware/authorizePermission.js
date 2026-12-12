
import authorizationService from "../services/authorizationService.js";

const authorizePermission = (permission) => {
  return async (req, res, next) => {
    try {
      // 1. Get authenticated user
      const userId = req.user?.id;

      // 2. Extract organization ID safely
      const organizationId =
        req.params?.organizationId ||
        req.body?.organizationId ||
        req.query?.organizationId;

      // 3. Verify authentication
      if (!userId) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      // 4. Verify organization ID
      if (!organizationId) {
        return res.status(400).json({
          success: false,
          message: "Organization ID is required",
        });
      }

      // 5. Check user permission
      const allowed = await authorizationService.can({
        userId,
        organizationId,
        permission,
      });

      // 6. Reject unauthorized requests
      if (!allowed) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission to perform this action",
        });
      }

      // 7. Continue to controller
      next();

    } catch (error) {
      console.error("Authorization middleware error:", error);

      return res.status(500).json({
        success: false,
        message: "Authorization failed",
      });
    }
  };
};

export default authorizePermission;
