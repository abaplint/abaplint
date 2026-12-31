import {IObject} from "./objects/_iobject";
import {AbstractToken} from "./abap/1_lexer/tokens/abstract_token";

export interface IObjectAndToken {
  object?: IObject;
  token?: AbstractToken;
  filename?: string;
}

export interface IDDICReferences {
  /** unresolved: name looked up without finding an object, adding an object with that name sets obj dirty */
  setUsing(obj: IObject, using: readonly IObjectAndToken[], unresolved?: string): void;
  addUsing(obj: IObject, using: IObjectAndToken | undefined): void;
  clear(obj: IObject): void;
  listUsing(obj: IObject): readonly IObjectAndToken[];
  listByFilename(filename: string, line: number): readonly IObjectAndToken[];
  listWhereUsed(obj: IObject): {type: string, name: string, token?: AbstractToken;
    filename?: string;}[];
}