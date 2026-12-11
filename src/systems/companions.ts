/**
 * Pet & Farm Mount Catalog + Wallet / Companion Store.
 *
 * Manages starter coins, exploration & village coin rewards, owned/equipped
 * pixel dog pets (follow everywhere), and rideable farm mounts (boost Village
 * speed and auto-park outside doors when entering houses).
 */

import { COMPANIONS } from '../constants';

export type PetId =
  | 'shepherd'
  | 'golden'
  | 'dachshund'
  | 'corgi'
  | 'rottweiler'
  | 'poodle';

export type MountId =
  | 'pig'
  | 'sheep'
  | 'cow'
  | 'llama'
  | 'ostrich'
  | 'horse';

export interface PetDef {
  readonly id: PetId;
  readonly name: string;
  readonly price: number;
  readonly description: string;
}

export interface MountDef {
  readonly id: MountId;
  readonly name: string;
  readonly price: number;
  /** Exact top row of the back/saddle inside the 28x26 side mount sprite. */
  readonly saddleY: number;
  /** Exact top row of the rider seat inside the 28x26 vertical (down/up) mount sprite. */
  readonly saddleYVertical: number;
  /** Horizontal seat shift toward the back when facing left (negated when facing right). */
  readonly saddleOffsetX: number;
  readonly description: string;
}

export const PET_CATALOG: readonly PetDef[] = [
  {
    id: 'shepherd',
    name: 'Shepherd',
    price: 15,
    description: 'Loyal scout with radar ears and boundless stamina.',
  },
  {
    id: 'golden',
    name: 'Golden',
    price: 20,
    description: 'Sunny tail-wagger who loves greeting every visitor.',
  },
  {
    id: 'dachshund',
    name: 'Dachshund',
    price: 20,
    description: 'Long, low, fearless little sausage companion.',
  },
  {
    id: 'corgi',
    name: 'Corgi',
    price: 25,
    description: 'Short legs, big ears, royal loaf energy.',
  },
  {
    id: 'rottweiler',
    name: 'Rottweiler',
    price: 25,
    description: 'Sturdy gentle guardian with classic tan markings.',
  },
  {
    id: 'poodle',
    name: 'Poodle',
    price: 30,
    description: 'Fluffy pastel showstopper with a springy trot.',
  },
];

export const MOUNT_CATALOG: readonly MountDef[] = [
  {
    id: 'pig',
    name: 'Rosy Pig',
    price: 20,
    saddleY: 17,
    saddleYVertical: 15,
    saddleOffsetX: 2,
    description: 'Surprisingly brisk trotter with a lucky curly tail.',
  },
  {
    id: 'sheep',
    name: 'Cloud Sheep',
    price: 20,
    saddleY: 16,
    saddleYVertical: 15,
    saddleOffsetX: 2,
    description: 'Like riding a bouncy woollen sofa across the village.',
  },
  {
    id: 'cow',
    name: 'Spotted Cow',
    price: 25,
    saddleY: 17,
    saddleYVertical: 15,
    saddleOffsetX: 2,
    description: 'Steady pasture cruiser with classic Holstein spots.',
  },
  {
    id: 'llama',
    name: 'Woolly Llama',
    price: 30,
    saddleY: 18,
    saddleYVertical: 14,
    saddleOffsetX: 2,
    description: 'Tall, proud mountain strider with plush fleece.',
  },
  {
    id: 'ostrich',
    name: 'Sprint Ostrich',
    price: 35,
    saddleY: 16,
    saddleYVertical: 14,
    saddleOffsetX: 1,
    description: 'Two-legged turbo bird built for cross-village dashes.',
  },
  {
    id: 'horse',
    name: 'Chestnut Horse',
    price: 40,
    saddleY: 17,
    saddleYVertical: 14,
    saddleOffsetX: 2,
    description: 'Classic noble steed with a flowing dark mane.',
  },
];

export function getMountDef(id: MountId): MountDef {
  const found = MOUNT_CATALOG.find((m) => m.id === id);
  if (!found) {
    throw new Error(`Unknown mount "${id}"`);
  }
  return found;
}

export function getPetDef(id: PetId): PetDef {
  const found = PET_CATALOG.find((p) => p.id === id);
  if (!found) {
    throw new Error(`Unknown pet "${id}"`);
  }
  return found;
}

export class CompanionStore {
  private coins: number = COMPANIONS.STARTER_COINS;
  private readonly ownedPets = new Set<PetId>();
  private readonly ownedMounts = new Set<MountId>();
  private equippedPet: PetId | null = null;
  private equippedMount: MountId | null = null;
  private riding = false;
  private readonly rewardedContentIds = new Set<string>();
  private readonly collectedLessonIds = new Set<string>();
  private readonly completedAiStageIds = new Set<string>();
  private readonly listeners = new Set<() => void>();

  public getCoins(): number {
    return this.coins;
  }

  public isPetOwned(id: PetId): boolean {
    return this.ownedPets.has(id);
  }

  public isMountOwned(id: MountId): boolean {
    return this.ownedMounts.has(id);
  }

  public getEquippedPet(): PetId | null {
    return this.equippedPet;
  }

  public getEquippedMount(): MountId | null {
    return this.equippedMount;
  }

  public isRiding(): boolean {
    return this.riding && this.equippedMount !== null;
  }

  public getActiveMountDef(): MountDef | null {
    if (!this.isRiding() || !this.equippedMount) return null;
    return getMountDef(this.equippedMount);
  }

  public addCoins(amount: number): void {
    if (amount <= 0) return;
    this.coins += amount;
    this.notify();
  }

  /** Awards coins the first time a portfolio item/prop is inspected. */
  public awardContentInspect(id: string): number {
    if (this.rewardedContentIds.has(id)) return 0;
    this.rewardedContentIds.add(id);
    this.coins += COMPANIONS.INSPECT_REWARD_COINS;
    this.notify();
    return COMPANIONS.INSPECT_REWARD_COINS;
  }

  /** Returns true if a Life Outside Pixels lesson card has already been collected. */
  public isLessonCollected(id: string): boolean {
    return this.collectedLessonIds.has(id);
  }

  /** Collects a lesson card once, adding 5 coins to the HUD wallet. Returns true on first collection. */
  public collectLessonCard(id: string, reward = 5): boolean {
    if (this.collectedLessonIds.has(id)) return false;
    this.collectedLessonIds.add(id);
    if (reward > 0) {
      this.coins += reward;
    }
    this.notify();
    return true;
  }

  /** Returns true if an AI workflow stage has been completed. */
  public isAiStageCompleted(id: string): boolean {
    return this.completedAiStageIds.has(id);
  }

  /** Returns the total number of completed AI workflow stages. */
  public getCompletedAiStagesCount(): number {
    return this.completedAiStageIds.size;
  }

  /** Marks an AI workflow stage complete once, awarding +10 coins to the HUD wallet. */
  public completeAiStage(id: string, reward = 10): boolean {
    if (this.completedAiStageIds.has(id)) return false;
    this.completedAiStageIds.add(id);
    if (reward > 0) {
      this.coins += reward;
    }
    this.notify();
    return true;
  }

  public buyOrEquipPet(id: PetId): { ok: boolean; reason?: string } {
    if (this.ownedPets.has(id)) {
      this.equippedPet = this.equippedPet === id ? null : id;
      this.notify();
      return { ok: true };
    }

    const def = getPetDef(id);
    if (this.coins < def.price) {
      return {
        ok: false,
        reason: `Need ${def.price - this.coins} more coins (explore rooms or collect village coins!)`,
      };
    }

    this.coins -= def.price;
    this.ownedPets.add(id);
    this.equippedPet = id;
    this.notify();
    return { ok: true };
  }

  public buyOrEquipMount(id: MountId): { ok: boolean; reason?: string } {
    if (this.ownedMounts.has(id)) {
      if (this.equippedMount === id) {
        this.equippedMount = null;
        this.riding = false;
      } else {
        this.equippedMount = id;
        this.riding = true;
      }
      this.notify();
      return { ok: true };
    }

    const def = getMountDef(id);
    if (this.coins < def.price) {
      return {
        ok: false,
        reason: `Need ${def.price - this.coins} more coins (explore rooms or collect village coins!)`,
      };
    }

    this.coins -= def.price;
    this.ownedMounts.add(id);
    this.equippedMount = id;
    this.riding = true;
    this.notify();
    return { ok: true };
  }

  public toggleRiding(): void {
    if (!this.equippedMount) return;
    this.riding = !this.riding;
    this.notify();
  }

  public setRiding(next: boolean): void {
    if (!this.equippedMount) {
      this.riding = false;
      return;
    }
    if (this.riding !== next) {
      this.riding = next;
      this.notify();
    }
  }

  public onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
