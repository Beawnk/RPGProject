import { beforeEach } from "vitest";

// The rate limiters count by calendar minute. A test that sends requests until one is refused
// sees its count start over if the minute turns in the middle, and fails now and then. So no
// test starts in the last seconds of a minute: it waits for the next one.
const WINDOW_MS = 60_000;
const ROOM_MS = 5_000;

beforeEach(async () => {
	const left = WINDOW_MS - (Date.now() % WINDOW_MS);
	if (left < ROOM_MS) await new Promise((resolve) => setTimeout(resolve, left + 50));
});
