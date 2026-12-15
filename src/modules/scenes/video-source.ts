import { BadRequestException } from '@nestjs/common';
import { VideoProvider, type VideoSource } from './scene.schema.js';

export const youtubeIdPattern = /^[A-Za-z0-9_-]{11}$/;

export function validateVideoSource(video: VideoSource): void {
  if (
    video.provider !== VideoProvider.YOUTUBE ||
    !youtubeIdPattern.test(video.videoId)
  ) {
    throw new BadRequestException(
      'A supported YouTube video identifier is required.',
    );
  }
  if (
    !Number.isSafeInteger(video.startMs) ||
    !Number.isSafeInteger(video.endMs) ||
    video.startMs < 0 ||
    video.endMs <= video.startMs
  ) {
    throw new BadRequestException(
      'Video endMs must be greater than startMs using integer source timestamps.',
    );
  }
}

export function sceneDuration(video: VideoSource): number {
  return video.endMs - video.startMs;
}

export function slugFromTitle(title: string, fallback: string): string {
  const slug = title
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/g, '');
  return slug || `scene-${fallback}`;
}
