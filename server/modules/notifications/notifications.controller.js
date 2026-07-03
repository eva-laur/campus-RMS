import {
  sendNotificationService,
  sendBulkNotificationService,
  getNotificationsByUserService,
  getUnreadCountService,
  markAsReadService,
  markAllAsReadService,
  deleteNotificationService,
} from "./notifications.service.js";
import Course from "../courses/courses.model.js";
import { ROLES } from "../../shared/constants/roles.js";

// POST /api/notifications  (admin sends to a specific user)
export const sendNotification = async (req, res) => {
  try {
    const { recipient, title, message, type, referenceId } = req.body;

    const notification = await sendNotificationService({
      recipient,
      title,
      message,
      type,
      referenceId,
    });

    res.status(201).json(notification);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

// POST /api/notifications/bulk  (admin broadcasts to many users, OR a
// course announcement — see courseId branch below)
export const sendBulkNotification = async (req, res) => {
  try {
    const { recipientIds, title, message, type, referenceId, courseId } = req.body;

    // Course-announcement path: recipients are derived from real enrollment,
    // never trusted from the client — otherwise any caller with
    // notifications:send could broadcast to an arbitrary recipientIds list.
    // A non-admin caller must actually be the course's lecturer.
    if (courseId) {
      const course = await Course.findById(courseId);
      if (!course) return res.status(404).json({ message: "Course not found" });
      if (req.user.role !== ROLES.ADMIN && course.lecturer.toString() !== req.user._id.toString()) {
        return res.status(403).json({ message: "You can only post announcements to courses you teach" });
      }
      if (course.students.length === 0) {
        return res.status(201).json({ sent: 0, notifications: [] });
      }
      const notifications = await sendBulkNotificationService(course.students, {
        title, message, type: type || "announcement", referenceId: course._id,
      });
      return res.status(201).json({ sent: notifications.length, notifications });
    }

    if (!Array.isArray(recipientIds) || recipientIds.length === 0) {
      return res.status(400).json({ message: "recipientIds must be a non-empty array" });
    }

    const notifications = await sendBulkNotificationService(recipientIds, {
      title,
      message,
      type,
      referenceId,
    });

    res.status(201).json({ sent: notifications.length, notifications });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

// GET /api/notifications/me  (logged-in user's own notifications)
export const getMyNotifications = async (req, res) => {
  try {
    const notifications = await getNotificationsByUserService(req.user._id);
    res.status(200).json(notifications);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

// GET /api/notifications/me/unread-count
export const getUnreadCount = async (req, res) => {
  try {
    const count = await getUnreadCountService(req.user._id);
    res.status(200).json({ unreadCount: count });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

// PATCH /api/notifications/:id/read
export const markAsRead = async (req, res) => {
  try {
    const notification = await markAsReadService(req.params.id, req.user._id);

    if (!notification) {
      return res.status(404).json({ message: "Notification not found" });
    }

    res.status(200).json(notification);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

// PATCH /api/notifications/me/read-all
export const markAllAsRead = async (req, res) => {
  try {
    await markAllAsReadService(req.user._id);
    res.status(200).json({ message: "All notifications marked as read" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};

// DELETE /api/notifications/:id
export const deleteNotification = async (req, res) => {
  try {
    const notification = await deleteNotificationService(req.params.id, req.user._id);

    if (!notification) {
      return res.status(404).json({ message: "Notification not found" });
    }

    res.status(200).json({ message: "Notification deleted" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: error.message });
  }
};
