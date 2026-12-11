import { useEffect, useState } from "react";
import { toast } from "sonner";
import { showDesktopNotification } from "@/utils/desktopNotifications";

export const useNotifications = () => {
  const [permission, setPermission] = useState<NotificationPermission>("default");

  useEffect(() => {
    if ("Notification" in window) {
      setPermission(Notification.permission);
    }
  }, []);

  const requestPermission = async () => {
    if (!("Notification" in window)) {
      toast.error("Notifications not supported in this browser");
      return false;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      
      if (result === "granted") {
        toast.success("Notifications enabled!");
        return true;
      } else {
        toast.error("Notification permission denied");
        return false;
      }
    } catch (error) {
      console.error("Error requesting notification permission:", error);
      return false;
    }
  };

  const sendNotification = (title: string, options?: NotificationOptions) => {
    if (permission !== "granted") return;
    const tag = options?.tag;
    const roomId = tag?.startsWith("room-") ? tag.slice("room-".length) : undefined;
    void showDesktopNotification({
      title,
      body: options?.body ?? "",
      tag,
      roomId,
      requireInteraction: options?.requireInteraction,
    });
  };

  return {
    permission,
    requestPermission,
    sendNotification,
    isSupported: "Notification" in window,
  };
};
