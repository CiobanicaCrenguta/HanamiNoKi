import {reddit, redis} from '@devvit/web/server'
import {K} from './keys.ts'
import {dayKey} from './time.ts'

export function postTitle(day: string = dayKey()): string {
  const date = new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
    weekday: 'long',
  })
  return `Hanami: grow today’s tree (${date})`
}

/** Posts today's tree and records it, so the scheduler won't post it again. */
export async function newPost(): Promise<{id: string; url: string}> {
  const day = dayKey()
  const post = await reddit.submitCustomPost({title: postTitle(day)})
  await redis.hSet(K.posts, {[day]: post.id})
  return {id: post.id, url: post.url}
}

/**
 * The scheduler's daily post (00:01 UTC): only when nothing has posted today
 * yet, so a moderator's menu post or a second run never makes a duplicate.
 * A failed post gives the day back, so the menu or a retry can still post it.
 */
export async function scheduledPost(): Promise<boolean> {
  const day = dayKey()
  if (!(await redis.hSetNX(K.posts, day, 'pending'))) return false
  try {
    await newPost()
    return true
  } catch (err) {
    await redis.hDel(K.posts, [day])
    throw err
  }
}
