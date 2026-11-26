import { useQuery } from '@tanstack/react-query';

import { getJson } from '../../../lib/http';
import { parseCoursesResponse, parseLiveClassesResponse } from './academyContract';

export const academyPaths = {
  courses: '/academy/courses',
  liveClasses: '/academy/live-classes',
} as const;

const academyRootKey = ['academy'] as const;

export const academyKeys = {
  all: academyRootKey,
  courses: () => [...academyRootKey, 'courses'] as const,
  liveClasses: () => [...academyRootKey, 'live-classes'] as const,
};

export function useCourses() {
  return useQuery({
    queryKey: academyKeys.courses(),
    queryFn: ({ signal }) => getJson(academyPaths.courses, parseCoursesResponse, signal),
  });
}

export function useLiveClasses() {
  return useQuery({
    queryKey: academyKeys.liveClasses(),
    queryFn: ({ signal }) => getJson(academyPaths.liveClasses, parseLiveClassesResponse, signal),
  });
}
