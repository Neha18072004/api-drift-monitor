import { request } from './request.js';

export const createMonitor = (values) => request('/monitors', { method: 'POST', body: values });

export const updateMonitor = (id, values) =>
  request(`/monitors/${id}`, { method: 'PATCH', body: values });

export const deleteMonitor = (id) => request(`/monitors/${id}`, { method: 'DELETE' });

export const checkMonitor = (id) => request(`/monitors/${id}/check`, { method: 'POST' });

export const acceptBaseline = (id) =>
  request(`/monitors/${id}/accept-baseline`, { method: 'POST' });
