import {IObject} from "./objects/_iobject";
import {AbstractToken} from "./abap/1_lexer/tokens/abstract_token";

export interface IObjectAndToken {
  object?: IObject;
  token?: AbstractToken;
  filename?: string;
}

export interface IWhereUsed {
  type: string;
  name: string;
  token?: AbstractToken;
  filename?: string;
}

export interface IDDICReferences {
  /** unresolved: names looked up without finding an object, adding an object with one of them sets obj dirty */
  setUsing(obj: IObject, using: readonly IObjectAndToken[], unresolved?: readonly string[]): void;
  /** returns and forgets the users of the name, only for cache invalidation in the registry */
  takeUnresolvedUsers(name: string): readonly {type: string, name: string}[];
  addUsing(obj: IObject, using: IObjectAndToken | undefined): void;
  clear(obj: IObject): void;
  listUsing(obj: IObject): readonly IObjectAndToken[];
  listByFilename(filename: string, line: number): readonly IObjectAndToken[];
  listWhereUsed(obj: IObject): IWhereUsed[];
}