package __PKG__;

import net.minecraft.block.Block;
import net.minecraft.block.BlockState;
import net.minecraft.block.entity.BlockEntity;
import net.minecraft.entity.Entity;
import net.minecraft.entity.EntityType;
import net.minecraft.entity.LightningEntity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.SpawnReason;
import net.minecraft.entity.boss.WitherEntity;
import net.minecraft.entity.boss.dragon.EnderDragonEntity;
import net.minecraft.entity.effect.StatusEffect;
import net.minecraft.entity.effect.StatusEffectInstance;
import net.minecraft.entity.mob.Monster;
import net.minecraft.entity.passive.AnimalEntity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.network.packet.s2c.play.SubtitleS2CPacket;
import net.minecraft.network.packet.s2c.play.TitleFadeS2CPacket;
import net.minecraft.network.packet.s2c.play.TitleS2CPacket;
import net.minecraft.particle.ParticleTypes;
import net.minecraft.particle.SimpleParticleType;
import net.minecraft.registry.Registries;
import net.minecraft.registry.entry.RegistryEntry;
import net.minecraft.server.MinecraftServer;
import net.minecraft.server.network.ServerPlayerEntity;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvent;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Vec3d;
import net.minecraft.world.GameMode;
import net.minecraft.world.Heightmap;
import net.minecraft.world.World;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.ThreadLocalRandom;

/** Actions and checks used by the custom rules (Fabric, Yarn mappings). */
public final class RuleActions {

    private RuleActions() {
    }

    public static Text color(String text) {
        return Text.literal(text.replaceAll("&([0-9a-fk-orA-FK-OR])", "§$1"));
    }

    private static Identifier id(String name) {
        return Identifier.of("minecraft", name.toLowerCase(java.util.Locale.ROOT));
    }

    public static String itemName(ItemStack stack) {
        return Registries.ITEM.getId(stack.getItem()).getPath().toUpperCase(java.util.Locale.ROOT);
    }

    public static String blockName(BlockState state) {
        return Registries.BLOCK.getId(state.getBlock()).getPath().toUpperCase(java.util.Locale.ROOT);
    }

    public static String entityName(Entity e) {
        return Registries.ENTITY_TYPE.getId(e.getType()).getPath().toUpperCase(java.util.Locale.ROOT);
    }

    // ---------- checks ----------

    public static boolean chance(double percent) {
        return percent >= 100 || ThreadLocalRandom.current().nextDouble(100) < percent;
    }

    public static boolean holding(ServerPlayerEntity p, String material) {
        return p != null && itemName(p.getMainHandStack()).equals(material);
    }

    public static boolean block(String type, String filter) {
        return switch (filter) {
            case "#ANY" -> true;
            case "#ORE" -> type.endsWith("_ORE") || type.equals("ANCIENT_DEBRIS");
            case "#LOG" -> type.endsWith("_LOG") || type.endsWith("_STEM") || type.endsWith("_WOOD");
            case "#LEAVES" -> type.endsWith("_LEAVES");
            default -> type.equals(filter);
        };
    }

    public static boolean entity(Entity e, String filter) {
        if (e == null) return false;
        return switch (filter) {
            case "#ANY" -> true;
            case "#HOSTILE" -> e instanceof Monster;
            case "#ANIMAL" -> e instanceof AnimalEntity;
            case "#PLAYER" -> e instanceof PlayerEntity;
            case "#BOSS" -> e instanceof WitherEntity || e instanceof EnderDragonEntity;
            default -> entityName(e).equals(filter);
        };
    }

    public static boolean world(Entity e, String name) {
        if (e == null) return false;
        World w = e.getEntityWorld();
        return switch (name) {
            case "nether" -> w.getRegistryKey() == World.NETHER;
            case "end" -> w.getRegistryKey() == World.END;
            default -> w.getRegistryKey() == World.OVERWORLD;
        };
    }

    public static boolean night(ServerWorld w) {
        long t = w.getTimeOfDay() % 24000L;
        return t >= 13000 && t <= 23000;
    }

    // ---------- messages ----------

    public static void message(ServerPlayerEntity p, String text) {
        p.sendMessage(color(text), false);
    }

    public static void actionBar(ServerPlayerEntity p, String text) {
        p.sendMessage(color(text), true);
    }

    public static void title(ServerPlayerEntity p, String title, String subtitle) {
        p.networkHandler.sendPacket(new TitleFadeS2CPacket(10, 60, 20));
        p.networkHandler.sendPacket(new SubtitleS2CPacket(color(subtitle)));
        p.networkHandler.sendPacket(new TitleS2CPacket(color(title)));
    }

    public static void broadcast(MinecraftServer server, String text) {
        server.getPlayerManager().broadcast(color(text), false);
    }

    // ---------- items ----------

    private static Item item(String name) {
        return Registries.ITEM.get(id(name));
    }

    public static void give(ServerPlayerEntity p, String material, int amount) {
        Item item = item(material);
        int left = Math.max(1, amount);
        while (left > 0) {
            int n = Math.min(left, item.getMaxCount());
            ItemStack stack = new ItemStack(item, n);
            if (!p.giveItemStack(stack)) p.dropItem(stack, false);
            left -= n;
        }
    }

    public static void drop(ServerWorld world, Vec3d at, String material, int amount) {
        Item item = item(material);
        int left = Math.max(1, amount);
        while (left > 0) {
            int n = Math.min(left, item.getMaxCount());
            Block.dropStack(world, BlockPos.ofFloored(at), new ItemStack(item, n));
            left -= n;
        }
    }

    public static void extraBlockDrops(ServerWorld world, BlockPos pos, BlockState state, BlockEntity blockEntity, ServerPlayerEntity p, int multiplier) {
        List<ItemStack> drops = Block.getDroppedStacks(state, world, pos, blockEntity, p, p.getMainHandStack());
        for (int i = 1; i < multiplier; i++) {
            for (ItemStack d : drops) Block.dropStack(world, pos, d.copy());
        }
    }

    public static void xp(ServerPlayerEntity p, int amount, boolean levels) {
        if (levels) p.addExperienceLevels(amount);
        else p.addExperience(amount);
    }

    // ---------- health ----------

    public static void heal(LivingEntity e, double hearts) {
        if (hearts <= 0) {
            e.setHealth(e.getMaxHealth());
            e.extinguish();
        } else {
            e.heal((float) (hearts * 2));
        }
    }

    public static void feed(ServerPlayerEntity p) {
        p.getHungerManager().setFoodLevel(20);
        p.getHungerManager().setSaturationLevel(20f);
    }

    public static void damage(LivingEntity e, double hearts, ServerPlayerEntity source) {
        ServerWorld world = (ServerWorld) e.getEntityWorld();
        e.damage(world, source != null && source != e ? world.getDamageSources().playerAttack(source) : world.getDamageSources().magic(), (float) (hearts * 2));
    }

    public static void kill(LivingEntity e) {
        e.kill((ServerWorld) e.getEntityWorld());
    }

    public static void effect(LivingEntity e, String key, int seconds, int level) {
        Optional<RegistryEntry.Reference<StatusEffect>> entry = Registries.STATUS_EFFECT.getEntry(id(key));
        entry.ifPresent(effect -> e.addStatusEffect(new StatusEffectInstance(effect, seconds * 20, Math.max(0, level - 1))));
    }

    public static void clearEffects(LivingEntity e) {
        e.clearStatusEffects();
    }

    // ---------- world ----------

    public static void lightning(ServerWorld world, Vec3d at, boolean harmless) {
        LightningEntity bolt = EntityType.LIGHTNING_BOLT.create(world, SpawnReason.TRIGGERED);
        if (bolt == null) return;
        bolt.setPosition(at.x, at.y, at.z);
        bolt.setCosmetic(harmless);
        world.spawnEntity(bolt);
    }

    public static void explode(ServerWorld world, Vec3d at, float power, boolean breakBlocks, Entity source) {
        world.createExplosion(source, at.x, at.y, at.z, power, breakBlocks ? World.ExplosionSourceType.TNT : World.ExplosionSourceType.NONE);
    }

    public static void fire(Entity e, int seconds) {
        e.setOnFireFor(seconds);
    }

    private static void push(Entity e, Vec3d v) {
        e.setVelocity(v);
        e.velocityDirty = true;
        e.fallDistance = 0;
    }

    public static void launch(Entity e, double power) {
        Vec3d v = e.getVelocity();
        push(e, new Vec3d(v.x, power, v.z));
    }

    public static void dash(Entity e, double power) {
        Vec3d dir = e.getRotationVector().normalize().multiply(power);
        push(e, new Vec3d(dir.x, Math.max(0.3, dir.y), dir.z));
    }

    public static void knockback(Entity e, Vec3d from, double power) {
        Vec3d away = e.getEntityPos().subtract(from);
        if (away.lengthSquared() < 0.01) away = new Vec3d(0, 0, 1);
        Vec3d v = away.normalize().multiply(power);
        push(e, new Vec3d(v.x, 0.45, v.z));
    }

    public static void randomTeleport(ServerPlayerEntity p, int radius) {
        ServerWorld world = (ServerWorld) p.getEntityWorld();
        ThreadLocalRandom r = ThreadLocalRandom.current();
        int x = r.nextInt(-radius, radius + 1);
        int z = r.nextInt(-radius, radius + 1);
        int y = world.getTopY(Heightmap.Type.MOTION_BLOCKING_NO_LEAVES, x, z);
        p.requestTeleport(x + 0.5, y + 1, z + 0.5);
    }

    public static void up(Entity e, int blocks) {
        e.requestTeleport(e.getX(), e.getY() + blocks, e.getZ());
    }

    public static void toSpawn(ServerPlayerEntity p) {
        ServerWorld world = (ServerWorld) p.getEntityWorld();
        int y = world.getTopY(Heightmap.Type.MOTION_BLOCKING_NO_LEAVES, 0, 0);
        p.requestTeleport(0.5, y + 1, 0.5);
    }

    public static void spawn(ServerWorld world, Vec3d at, String type, int amount) {
        EntityType<?> t = Registries.ENTITY_TYPE.get(id(type));
        for (int i = 0; i < amount; i++) {
            Entity e = t.create(world, SpawnReason.COMMAND);
            if (e == null) return;
            e.refreshPositionAndAngles(at.x + (i % 3 - 1), at.y, at.z + (i / 3 % 3 - 1), 0f, 0f);
            world.spawnEntity(e);
        }
    }

    public static void sound(ServerWorld world, Vec3d at, String key) {
        SoundEvent sound = Registries.SOUND_EVENT.get(Identifier.of("minecraft", key));
        if (sound != null) world.playSound(null, at.x, at.y, at.z, sound, SoundCategory.PLAYERS, 1f, 1f);
    }

    public static void particles(ServerWorld world, Vec3d at, String name) {
        SimpleParticleType type = switch (name) {
            case "HEART" -> ParticleTypes.HEART;
            case "FLAME" -> ParticleTypes.FLAME;
            case "PORTAL" -> ParticleTypes.PORTAL;
            case "TOTEM_OF_UNDYING" -> ParticleTypes.TOTEM_OF_UNDYING;
            case "END_ROD" -> ParticleTypes.END_ROD;
            case "SNOWFLAKE" -> ParticleTypes.SNOWFLAKE;
            case "CLOUD" -> ParticleTypes.CLOUD;
            case "NOTE" -> ParticleTypes.NOTE;
            case "CRIT" -> ParticleTypes.CRIT;
            case "SOUL_FIRE_FLAME" -> ParticleTypes.SOUL_FIRE_FLAME;
            case "ELECTRIC_SPARK" -> ParticleTypes.ELECTRIC_SPARK;
            default -> ParticleTypes.HAPPY_VILLAGER;
        };
        world.spawnParticles(type, at.x, at.y + 1, at.z, 30, 0.5, 0.7, 0.5, 0.05);
    }

    public static void fly(ServerPlayerEntity p, boolean toggle) {
        boolean on = !toggle || !p.getAbilities().allowFlying;
        p.getAbilities().allowFlying = on;
        if (!on) p.getAbilities().flying = false;
        p.sendAbilitiesUpdate();
    }

    public static void gamemode(ServerPlayerEntity p, String mode) {
        GameMode gm = switch (mode) {
            case "CREATIVE" -> GameMode.CREATIVE;
            case "ADVENTURE" -> GameMode.ADVENTURE;
            case "SPECTATOR" -> GameMode.SPECTATOR;
            default -> GameMode.SURVIVAL;
        };
        p.changeGameMode(gm);
    }

    public static void kick(ServerPlayerEntity p, String message) {
        p.networkHandler.disconnect(color(message));
    }

    public static void console(MinecraftServer server, String command) {
        server.getCommandManager().parseAndExecute(server.getCommandSource(), command.startsWith("/") ? command.substring(1) : command);
    }
}
