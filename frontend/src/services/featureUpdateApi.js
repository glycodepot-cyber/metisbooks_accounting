import { axiosInstance } from "../utils/baseurl";

export const fetchUnseenFeatureUpdates = async () => {
  const response = await axiosInstance.get("/feature-updates/unseen");
  return response.data?.data || [];
};

export const markFeatureUpdateRead = async (id) => {
  const response = await axiosInstance.post(`/feature-updates/${id}/read`);
  return response.data;
};

export const markAllFeatureUpdatesRead = async () => {
  const response = await axiosInstance.post("/feature-updates/read-all");
  return response.data;
};
