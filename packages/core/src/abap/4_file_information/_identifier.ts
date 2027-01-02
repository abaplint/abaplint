import {Position} from "../../position";
import {AbstractToken} from "../1_lexer/tokens/abstract_token";

/** the escape character "!" in front of a name is not a part of the name, "!foo" is "foo" */
export function removeEscape(name: string): string {
  return name.startsWith("!") ? name.substring(1) : name;
}

export class Identifier {
  private readonly token: AbstractToken;
  protected readonly filename: string;

  public constructor(token: AbstractToken, filename: string) {
    this.token = token;
    this.filename = filename;
  }

  public getName() {
    // todo, should this be handled in the parser instead?
    return removeEscape(this.token.getStr());
  }

  public equals(id: Identifier): boolean {
    // note how the boolean condition is evalulated lazily
    return id.getStart().equals(this.getStart())
      && id.getFilename() === this.getFilename();
  }

  public getToken(): AbstractToken {
    return this.token;
  }

  public getFilename(): string {
    return this.filename;
  }

  public getStart(): Position {
    return this.token.getStart();
  }

  public getEnd(): Position {
    return this.token.getEnd();
  }
}