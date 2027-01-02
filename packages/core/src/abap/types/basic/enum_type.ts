import {AbstractType, AbstractTypeData} from "./_abstract_type";
import {Identifier} from "../../4_file_information/_identifier";

/** an enumerated constant, value is the text behind VALUE, "IS INITIAL" included, undefined without VALUE */
export type EnumConstant = {
  readonly identifier: Identifier,
  readonly value: string | undefined,
};

export class EnumType extends AbstractType {
  private readonly baseType: AbstractType | undefined;
  private readonly constants: readonly EnumConstant[];

  public constructor(input?: AbstractTypeData, baseType?: AbstractType, constants: readonly EnumConstant[] = []) {
    super(input);
    this.baseType = baseType;
    this.constants = constants;
  }

  /** the type of the values, i without BASE TYPE, undefined if it is not known */
  public getBaseType(): AbstractType | undefined {
    return this.baseType;
  }

  /** the enumerated constants in the order of the source */
  public getConstants(): readonly EnumConstant[] {
    return this.constants;
  }

  public toText() {
    return "enum";
  }

  public isGeneric() {
    return false;
  }

  public toABAP(): string {
    return this.getQualifiedName() || "enum";
  }

  public containsVoid() {
    return false;
  }

  public toCDS() {
    return "abap.TODO_ENUM";
  }
}
