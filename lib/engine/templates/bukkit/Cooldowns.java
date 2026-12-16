package __PKG__;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Per-player cooldowns, grouped by a key such as "heal" or "item:frost_blade". */
public final class Cooldowns {

    private final Map<String, Map<UUID, Long>> until = new HashMap<>();

    /** Seconds left, or 0 when ready. */
    public long remaining(String key, UUID player) {
        Map<UUID, Long> map = until.get(key);
        Long end = map == null ? null : map.get(player);
        if (end == null) return 0;
        long left = (end - System.currentTimeMillis() + 999) / 1000;
        return Math.max(0, left);
    }

    public void start(String key, UUID player, long seconds) {
        if (seconds <= 0) return;
        until.computeIfAbsent(key, k -> new HashMap<>()).put(player, System.currentTimeMillis() + seconds * 1000L);
    }

    public void clear(String key, UUID player) {
        Map<UUID, Long> map = until.get(key);
        if (map != null) map.remove(player);
    }
}
