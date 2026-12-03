import {IObject} from "./objects/_iobject";
import {AbstractToken} from "./abap/1_lexer/tokens/abstract_token";

export interface IObjectAndToken {
  object?: IObject;
  token?: AbstractToken;
  filename?: string;
  /** a lookup that found nothing: the object type and name it looked for, adding such an object finds the user */
  type?: string;
  name?: string;
}

export interface IDDICReferences {
  setUsing(obj: IObject, using: readonly IObjectAndToken[]): void;
  addUsing(obj: IObject, using: IObjectAndToken | undefined): void;
  clear(obj: IObject): void;
  listUsing(obj: IObject): readonly IObjectAndToken[];
  listByFilename(filename: string, line: number): readonly IObjectAndToken[];
  listWhereUsed(obj: IObject): {type: string, name: string, token?: AbstractToken;
    filename?: string;}[];
}