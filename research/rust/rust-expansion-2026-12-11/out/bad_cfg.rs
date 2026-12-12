#[cfg(feature = "asycn")]
pub fn typo_feature() {}

#[cfg(my_undeclared_flag)]
pub fn undeclared_custom() {}
