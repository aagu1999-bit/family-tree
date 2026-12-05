export type Person = {
  id: string;
  full_name: string;
  age: number | null;
  birthday: string | null;
  country: string | null;
  region: string | null;
  bio: string | null;
  photo_url: string | null;
  deceased: boolean;
  /** Added to connect relatives; "not named yet". */
  placeholder?: boolean;
  created_at: string;
};

export type PersonInput = Omit<Person, 'id' | 'created_at'> & { id?: string };

export type RelType =
  | 'parent_of'
  | 'spouse_of'
  | 'sibling_of'
  | 'grandparent_of'
  | 'aunt_uncle_of'
  | 'cousin_of';

export type Relationship = { id: string; from_id: string; to_id: string; type: RelType };

export type Tree = { people: Person[]; relationships: Relationship[]; families: Family[]; memberships: Membership[] };

export type Family = { id: string; name: string; invite_code: string };
/** kind: the family someone was born into, or one they married into (older data has no kind = born). */
export type Membership = { person_id: string; family_id: string; kind?: 'born' | 'married' };
export type JoinInfo = { tree_name: string; family_id?: string; family_name?: string };
