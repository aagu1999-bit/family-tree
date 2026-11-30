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

export type Tree = { people: Person[]; relationships: Relationship[] };
