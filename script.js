let buttons = document.querySelectorAll(".card-button button");
let cartList = document.querySelector("#cartList");
let emptyMsg = document.querySelector("#emptyMsg");
let totalText = document.querySelector("#total");
let countText = document.querySelector("#count");
// let names = document.querySelectorAll(".name");
let names = [
    "Burgundy heels",
    "Leather handbag",
    "Silk dress",
    "Gold necklace",
    "Black block heels",
    "Mini crossbody",
    "Linen blouse",
    "Pearl earrings",
    "Nude stilettos",
    "Tote bag",
    "Pleated skirt",
    "Silk scarf",
    "Beige coat",
    "Satin pumps",
    "Clutch bag",
    "Gold bracelet"
];
let prices = [
    850 , 1200, 950, 400,
    780, 900, 520, 250,
    820, 1100, 480, 300,
    1800, 700, 650, 350
];
// let prices = document.querySelectorAll(".price");
let total = 0;
let count = 0;
for (let i = 0; i < buttons.length; i++) {
  buttons[i].addEventListener("click", function () {
    if (buttons[i].innerHTML == "Add to cart") {
      let item = document.createElement("p");
      item.textContent = names[i]+ " - " + prices[i] ;
      cartList.appendChild(item);
      total = total + prices[i];
      count = count + 1;
      totalText.textContent = "Total: " + total ;
      countText.textContent = "(" + count + ")";
      emptyMsg.classList.add("hidden");
      buttons[i].innerHTML = "Added";

      let removeBtn = document.createElement("button");
      removeBtn.textContent = "Remove";
      item.appendChild(removeBtn);
      removeBtn.addEventListener("click", function () {
        cartList.removeChild(item);
        total = total - prices[i];
        count = count - 1;
        totalText.textContent = "Total: " + total + " EGP";
        countText.textContent = "(" + count + ")";
        buttons[i].innerHTML = "Add to cart";
        if (count == 0) {
          emptyMsg.classList.remove("hidden");
        }
      });

    }

  });

}

let clearBtn = document.querySelector("#clearBtn");
clearBtn.addEventListener("click", function () {
  cartList.innerHTML = "";
  total = 0;
  count = 0;
  totalText.textContent = "Total: 0 EGP";
  countText.textContent = "(0)";
  emptyMsg.classList.remove("hidden");
  for (let i = 0; i < buttons.length; i++) 
  {
    buttons[i].innerHTML = "Add to cart";
  }

});

let confirmBtn = document.querySelector("#confirmBtn");
let errorText = document.querySelector("#error");
confirmBtn.addEventListener("click", function () {
  let name = document.querySelector("#name").value;
  let email = document.querySelector("#email").value;
  let phone = document.querySelector("#phone").value;
  if (count == 0)
  {
    errorText.textContent = "Add something to your cart first.";
  }
  else if (name == "" / email == "" / phone == "") 
  {
    errorText.textContent = "Please fill in your name, email and phone.";
  }
  else
  {
    errorText.textContent = "";
    alert("Thank you " + name + ", your order is confirmed!");
    cartList.innerHTML = "";
    total = 0;
    count = 0;
    totalText.textContent = "Total: 0 EGP";
    countText.textContent = "(0)";
    emptyMsg.classList.remove("hidden");
    for (let i = 0; i < buttons.length; i++)
    {
      buttons[i].innerHTML = "Add to cart";
    }

  }

});
let reviewBtn = document.querySelector("#reviewBtn");
let reviewList = document.querySelector("#reviewList");
reviewBtn.addEventListener("click", function () 
{
  let name = document.querySelector("#revName").value;
  let reviewText = document.querySelector("#revText").value;
  if (name == "" || reviewText == "") {

    alert("Write your name and your review first.");

  }

  else
  {

    let review = document.createElement("p");
    review.classList.add("review");
    review.textContent = name + ": " + reviewText;
    reviewList.appendChild(review);
  }
});
