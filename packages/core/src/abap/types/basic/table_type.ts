import {AbstractType} from "./_abstract_type";

export enum TableAccessType {
  standard = "STANDARD",
  sorted = "SORTED",
  hashed = "HASHED",
  index = "INDEX",
  any = "ANY",
}

export enum TableKeyType {
  default = "DEFAULT",
  user = "USER",
  empty = "EMPTY",
}

export type ITableKey = {
  name: string,
  type: TableAccessType,
  keyFields: string[],
  isUnique: boolean,
  /** alias name of the key, "WITH ... KEY keyname ALIAS name COMPONENTS ..." */
  alias?: string,
};

export type ITableOptions = {
  withHeader: boolean,
  keyType: TableKeyType,
  primaryKey?: ITableKey,
  secondary?: ITableKey[],
  /** from "INITIAL SIZE n", undefined if not given */
  initialSize?: number,
};

export class TableType extends AbstractType {
  private readonly rowType: AbstractType;
  private readonly options: ITableOptions;

  public constructor(rowType: AbstractType, options: ITableOptions, qualifiedName?: string, description?: string, ddicName?: string) {
    super({
      qualifiedName: qualifiedName,
      description: description,
      ddicName: ddicName,
    });
    this.rowType = rowType;
    this.options = options;
    if (options.primaryKey?.type === TableAccessType.standard && options.primaryKey.isUnique === true) {
      throw new Error("STANDARD tables cannot have UNIQUE key");
    }
  }

  public getOptions(): ITableOptions {
    return this.options;
  }

  public isWithHeader(): boolean {
    return this.options.withHeader;
  }

  public getAccessType(): TableAccessType | undefined {
    return this.options.primaryKey?.type;
  }

  /** finds a secondary key by its name or its alias, case insensitive */
  public findSecondaryKey(name: string): ITableKey | undefined {
    const upper = name.toUpperCase();
    return this.options.secondary?.find(k => k.name.toUpperCase() === upper || k.alias?.toUpperCase() === upper);
  }

  public getRowType(): AbstractType {
    return this.rowType;
  }

  public toABAP(): string {
// todo, this is used for downport, so use default key for now
    return "STANDARD TABLE OF " + this.rowType.toABAP() + " WITH DEFAULT KEY";
  }

  public toText(level: number) {
    const type = this.rowType;

    if (this.options.withHeader === true) {
      return "Table with header of " + type.toText(level + 1);
    } else {
      return "Table of " + type.toText(level + 1);
    }
  }

  public isGeneric() {
    const access = this.getAccessType();
    if (access === TableAccessType.index || access === TableAccessType.any) {
      // the table kind is left open, also when the key is given
      return true;
    }
    if (this.options.primaryKey?.type !== TableAccessType.standard
        && this.options.keyType === TableKeyType.user
        && this.options.primaryKey?.keyFields.length === 0) {
      return true;
    }
    return this.rowType.isGeneric();
  }

  public containsVoid() {
    return this.rowType.containsVoid();
  }

  public containsUnknown() {
    return this.rowType.containsUnknown();
  }

  public toCDS() {
    return "abap.TODO_TABLE";
  }
}